import { NextRequest, NextResponse } from "next/server";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { createClient } from "@/lib/supabase/server";
import { queryDb } from "@/lib/db-server";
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

    const hasSupabaseSession = req.cookies.getAll().some(({ name }) =>
      /^sb-.+-auth-token(?:\.\d+)?$/.test(name)
    );
    if (!token && !hasSupabaseSession) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const session = await resolveVerifiedSession(token);
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }
    const { userId, role } = session;

    let profile;
    if (role) {
      const { rows } = await queryDb(
        "SELECT * FROM public.profiles WHERE id::text = $1", [userId]
      );
      profile = rows[0];
    } else {
      const { data, error } = await createClient().from("profiles")
        .select("*").eq("id", userId).maybeSingle();
      if (error) throw error;
      profile = data;
    }

    if (profile?.is_suspended) {
      return NextResponse.json({ authenticated: false, error: "ACCOUNT_SUSPENDED" }, { status: 403 });
    }

    const isOnboardingDone = profile?.onboarding_completed === true;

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
        name: profile?.display_name || profile?.name || "Learner",
        phone: profile?.phone,
        ageBand: profile?.age_band || "18+",
        careerStage: profile?.career_stage || (profile?.age_band === "13-15" ? "JUNIOR" : profile?.age_band === "16-18" ? "STUDENT" : "PROFESSIONAL"),
        gradeLevel: profile?.grade_level || "College",
        onboarding_completed: isOnboardingDone,
      }
    });
  } catch (error) {
    console.warn("Session profile verification failed", (error as { code?: string })?.code ?? "unknown");
    return NextResponse.json({ authenticated: false }, { status: 503 });
  }
}
