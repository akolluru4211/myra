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

  const explicitToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    req.headers.get("x-session-token");
  const legacyToken = req.cookies.get("edworld_session")?.value;

  // Refresh the browser session through its Supabase cookies before trying token-only auth.
  try {
    const supabaseServer = createServerSupabase();
    let { data: { user } } = await supabaseServer.auth.getUser();
    if (!user && explicitToken && !explicitToken.startsWith("edw_") && explicitToken.split(".").length === 3) {
      ({ data: { user } } = await supabaseServer.auth.getUser(explicitToken));
    }
    if (user?.id) {
      userId = user.id;
      email = user.email;
      role = "CLIENT";
    }
  } catch {
    // A separately verified EdWorld token can still authenticate the request.
  }

  if (!userId) {
    for (const token of [explicitToken, legacyToken]) {
      if (!token) continue;
      const session = validateSession(token);
      if (session.valid && session.userId) {
        userId = session.userId;
        role = session.role || "CLIENT";
        authMethod = "stateless_token";
        break;
      }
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
        `SELECT p.email, p.role, p.age_band, p.is_admin,
          coalesce((to_jsonb(p)->>'is_teacher')::boolean,false) is_teacher
          FROM public.profiles p WHERE p.id = $1::uuid LIMIT 1;`,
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
