import { NextRequest } from "next/server";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { validateSession } from "@/lib/otp-service";
import { getDbPool } from "@/lib/db-server";
import type { UserRole } from "@/lib/types";

export interface AuthenticatedServerUser {
  userId: string;
  email?: string;
  role: UserRole | string;
  ageBand?: string;
  isAdmin?: boolean;
  isTeacher?: boolean;
  authMethod: "supabase_ssr" | "stateless_token" | "internal_secret";
}

/**
 * Resolves the authenticated caller across all supported EdWorld Co. auth flows:
 * 1. Supabase SSR / Google OAuth session cookies
 * 2. EdWorld stateless HMAC-signed `edw_tok_*` or legacy `edw_sess_*` / `usr_*` tokens
 * 3. `Authorization: Bearer <token>` header
 * 4. Configured `x-internal-secret` service-to-service header
 */
export async function resolveAuthenticatedUser(
  req: NextRequest
): Promise<AuthenticatedServerUser | null> {
  let userId: string | null = null;
  let email: string | undefined;
  let role: string = "CLIENT";
  let authMethod: AuthenticatedServerUser["authMethod"] = "supabase_ssr";

  const token =
    req.cookies.get("edworld_session")?.value ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    req.headers.get("x-session-token");

  // 1. Check Supabase SSR / OAuth session
  try {
    const supabaseServer = createServerSupabase();
    const {
      data: { user },
    } = await supabaseServer.auth.getUser(
      token && token.includes(".") && !token.startsWith("edw_tok_") ? token : undefined
    );
    if (user?.id) {
      userId = user.id;
      email = user.email;
      role = (user.user_metadata?.role as string) || "CLIENT";
      authMethod = "supabase_ssr";
    }
  } catch {
    // Ignore SSR lookup errors and fall back to EdWorld token validation
  }

  // 2. Fallback to EdWorld stateless / OTP / login token
  if (!userId && token) {
    const sess = validateSession(token);
    if (sess.valid && sess.userId) {
      userId = sess.userId;
      role = sess.role || "CLIENT";
      authMethod = "stateless_token";
    }
  }

  // 3. Fallback to internal service secret
  if (!userId) {
    const internalSecret = process.env.INTERNAL_SERVICE_SECRET;
    if (internalSecret && req.headers.get("x-internal-secret") === internalSecret) {
      const headerUid = req.headers.get("x-user-id");
      if (headerUid) {
        userId = headerUid;
        role = req.headers.get("x-user-role") || "ADMIN";
        authMethod = "internal_secret";
      }
    }
  }

  if (!userId) return null;

  // 4. Hydrate authoritative role & ageBand from DB when userId is a UUID
  let ageBand = "18+";
  let isAdmin = false;
  let isTeacher = false;

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
  if (isUuid) {
    try {
      const pool = getDbPool();
      const profRes = await pool.query(
        `SELECT email, role, age_band, is_admin, is_teacher FROM public.profiles WHERE id = $1::uuid LIMIT 1;`,
        [userId]
      );
      if (profRes.rows.length > 0) {
        const p = profRes.rows[0];
        email = email || p.email || undefined;
        ageBand = p.age_band || "18+";
        isAdmin = Boolean(p.is_admin);
        isTeacher = Boolean(p.is_teacher);
        if (p.role) role = String(p.role);
        if (isAdmin && role === "CLIENT") role = "ADMIN";
        else if (isTeacher && role === "CLIENT") role = "TEACHER";
      }
    } catch {
      // Non-fatal: retain token role
    }
  }

  return {
    userId,
    email,
    role,
    ageBand,
    isAdmin,
    isTeacher,
    authMethod,
  };
}
