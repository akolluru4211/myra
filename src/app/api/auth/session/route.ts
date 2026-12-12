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

    const explicitToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      req.headers.get("x-session-token");
    const legacyToken = req.cookies.get("edworld_session")?.value;
    let sessionUnavailable = false;
    let verifiedBrowserSession = false;
    let userId: string | undefined;
    let role: string | undefined;

    // A browser session can refresh even when its copied access token has expired.
    try {
      const supabase = createServerSupabase();
      const { data: { user }, error } = await supabase.auth.getUser();
      userId = user?.id;
      verifiedBrowserSession = Boolean(userId);
      sessionUnavailable = Boolean(error && (
        error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500
      ));
      if (!userId && explicitToken && !explicitToken.startsWith("edw_") && explicitToken.split(".").length === 3) {
        const result = await supabase.auth.getUser(explicitToken);
        userId = result.data.user?.id;
      }
    } catch {
      sessionUnavailable = true;
    }

    if (!userId) {
      for (const token of [explicitToken, legacyToken]) {
        if (!token) continue;
        const session = validateSession(token);
        if (session.valid && session.userId) {
          userId = session.userId;
          role = session.role;
          break;
        }
      }
    }

    if (!userId) {
      return sessionUnavailable
        ? NextResponse.json({ authenticated: false, error: "SESSION_UNAVAILABLE" }, { status: 503 })
        : NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const { rows: [profile] } = await queryDb("SELECT * FROM public.profiles WHERE id::text = $1", [userId]);
    if (!profile) {
      return NextResponse.json({ authenticated: false, error: "PROFILE_UNAVAILABLE" }, { status: 503 });
    }

    if (profile?.is_suspended) {
      return NextResponse.json({ authenticated: false, error: "ACCOUNT_SUSPENDED" }, { status: 403 });
    }

    if (req.nextUrl.searchParams.get("diagnostics") === "1") {
      // Inspect the original sign-in token only after independently authenticating the request.
      // The decoded claim is diagnostic and never grants access.
      let originalAccessTokenExpired: boolean | null = null;
      if (verifiedBrowserSession && legacyToken?.split(".").length === 3) {
        try {
          const payload = JSON.parse(Buffer.from(legacyToken.split(".")[1], "base64url").toString("utf8"));
          if (payload.sub === userId && Number.isFinite(payload.exp)) {
            originalAccessTokenExpired = payload.exp <= Math.floor(Date.now() / 1000);
          }
        } catch {
          // Older session formats do not provide expiry diagnostics.
        }
      }
      return NextResponse.json(
        { authenticated: true, verifiedBrowserSession, originalAccessTokenExpired },
        { headers: { "Cache-Control": "private, no-store" } },
      );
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
