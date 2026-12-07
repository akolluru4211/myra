import { NextRequest, NextResponse } from "next/server";
import { validateSession } from "@/lib/otp-service";
import { supabase } from "@/lib/supabase";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";
import { BoundedTtlCache } from "@/lib/cache/bounded-cache";

// Bounded in-memory profile cache to avoid redundant database calls and unbounded heap growth
const CACHE_TTL_MS = 30 * 1000; // 30 seconds
const profileCache = new BoundedTtlCache<any>(1000, CACHE_TTL_MS);

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limiter = rateLimit(`session_${ip}`, { limit: 120, windowMs: 60 * 1000 });
    if (!limiter.allowed) {
      return NextResponse.json({ authenticated: false, error: "RATE_LIMIT_EXCEEDED" }, { status: 429 });
    }

    const token = 
      req.cookies.get("edworld_session")?.value ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      req.headers.get("x-session-token");

    let valid = false;
    let userId: string | undefined;
    let role: string | undefined;

    if (token) {
      const res = validateSession(token);
      valid = res.valid;
      userId = res.userId;
      role = res.role;
    }

    // Fallback: Verify active Supabase SSR / OAuth JWT session if custom session token wasn't matched
    if (!valid || !userId) {
      try {
        const supabaseServer = createServerSupabase();
        const { data: { user: sbUser } } = await supabaseServer.auth.getUser(
          token && token.includes(".") ? token : undefined
        );
        if (sbUser?.id) {
          valid = true;
          userId = sbUser.id;
          role = (sbUser.user_metadata?.role as string) || "CLIENT";
        }
      } catch {
        // Ignore SSR fallback error
      }
    }

    if (!valid || !userId) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    // Check fast cache first
    let profile = profileCache.get(userId) ?? null;

    if (!profile) {
      // Fetch fresh profile with a 1.2s timeout so slow networks never freeze navigation
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
        
        let queryPromise: Promise<{ data: any }>;
        if (isUuid) {
          queryPromise = Promise.resolve(
            supabase
              .from("profiles")
              .select("id, email, name, role, age_band, career_stage, grade_level, phone, is_suspended, onboarding_completed")
              .eq("id", userId)
              .maybeSingle()
          );
        } else {
          // If non-UUID ID (e.g. usr_...), lookup by active session email if mapped or fallback
          queryPromise = Promise.resolve({
            data: {
              id: userId,
              name: "Edworld Student",
              role: role || "CLIENT",
              onboarding_completed: true,
              career_stage: "STUDENT",
              age_band: "18+",
            }
          });
        }

        const timeoutPromise = new Promise<{ data: any }>((resolve) =>
          setTimeout(() => resolve({ data: null }), 1200)
        );

        const result = await Promise.race([queryPromise, timeoutPromise]);
        profile = result?.data || null;

        if (profile) {
          profileCache.set(userId, profile, CACHE_TTL_MS);
        }
      } catch (e) {
        // Fallback gracefully on query error
        profile = null;
      }
    }

    if (profile?.is_suspended) {
      return NextResponse.json({ authenticated: false, error: "ACCOUNT_SUSPENDED" }, { status: 403 });
    }

    const isOnboardingDone = Boolean(profile?.onboarding_completed);

    return NextResponse.json({
      authenticated: true,
      userId,
      role: role || profile?.role || "CLIENT",
      profile: {
        ...profile,
        onboarding_completed: isOnboardingDone,
      },
      user: {
        uid: userId,
        email: profile?.email || "",
        name: profile?.name || "Learner",
        phone: profile?.phone,
        ageBand: profile?.age_band || "18+",
        careerStage: profile?.career_stage || (profile?.age_band === "13-15" ? "JUNIOR" : profile?.age_band === "16-18" ? "STUDENT" : "PROFESSIONAL"),
        gradeLevel: profile?.grade_level || "College",
        onboarding_completed: isOnboardingDone,
      }
    });
  } catch (err) {
    return NextResponse.json({ authenticated: false }, { status: 500 });
  }
}
