import { NextRequest, NextResponse } from "next/server";
import { validateSession } from "@/lib/otp-service";
import { queryDb } from "@/lib/db-server";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";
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
          role = undefined;
        }
      } catch {
        // Ignore SSR fallback error
      }
    }

    if (!valid || !userId) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const { rows: [profile] } = await queryDb("SELECT * FROM public.profiles WHERE id::text = $1", [userId]);
    if (!profile) {
      return NextResponse.json({ authenticated: false, error: "PROFILE_UNAVAILABLE" }, { status: 503 });
    }

    if (profile?.is_suspended) {
      return NextResponse.json({ authenticated: false, error: "ACCOUNT_SUSPENDED" }, { status: 403 });
    }

    const isOnboardingDone = Boolean(profile?.onboarding_completed);

    return NextResponse.json({
      authenticated: true,
      userId,
      role: profile.role || role || "CLIENT",
      profile: {
        ...profile,
        onboarding_completed: isOnboardingDone,
      },
      user: {
        uid: userId,
        email: profile?.email || "",
        name: profile.display_name || profile.name || "Learner",
        phone: profile?.phone,
        ageBand: profile?.age_band || "18+",
        careerStage: profile?.career_stage || (profile?.age_band === "13-15" ? "JUNIOR" : profile?.age_band === "16-18" ? "STUDENT" : "PROFESSIONAL"),
        gradeLevel: profile?.grade_level || "College",
        onboarding_completed: isOnboardingDone,
      }
    });
  } catch (err) {
    return NextResponse.json({ authenticated: false, error: "SESSION_UNAVAILABLE" }, { status: 503 });
  }
}
