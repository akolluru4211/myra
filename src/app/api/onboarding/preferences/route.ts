import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireStudioAuth, sanitizeStringArray } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

const ALLOWED_ONBOARDING_GOALS = new Set([
  "manage_college_life",
  "pass_examinations",
  "find_friends",
  "discover_events",
  "find_earning_opportunities",
  "learn_new_skills",
  "find_internships",
  "build_projects",
  "explore_research",
  "just_explore",
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { rows } = await queryDb(
      `SELECT user_id, goals, onboarding_skipped, notification_prefs, updated_at
       FROM public.student_preferences WHERE user_id = $1::uuid LIMIT 1`,
      [auth.userId]
    );

    const prefs = rows[0] || {
      user_id: auth.userId,
      goals: [],
      onboarding_skipped: false,
      notification_prefs: {
        classes: true,
        assignments: true,
        exams: true,
        attendance: true,
        community: true,
        events: true,
        opportunities: true,
      },
    };

    return NextResponse.json({ success: true, preferences: prefs });
  } catch (err) {
    console.error("[Onboarding Preferences GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load preferences" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const rawGoals = sanitizeStringArray(body?.goals, 12);
    const goals = rawGoals.filter((g) => ALLOWED_ONBOARDING_GOALS.has(g));
    const skipped = body?.skipped === true;
    if ((body?.skipped !== undefined && typeof body.skipped !== "boolean") ||
        !Array.isArray(body?.goals) || !goals.length || goals.length !== body.goals.length ||
        (skipped && (goals.length !== 1 || goals[0] !== "just_explore"))) {
      return NextResponse.json({ success: false, error: "Choose a goal or skip for now." }, { status: 400 });
    }

    const { rows } = await queryDb(
      `WITH completed AS (
         UPDATE public.profiles SET onboarding_completed = true WHERE id = $1::uuid RETURNING id
       )
       INSERT INTO public.student_preferences (user_id, goals, onboarding_skipped, updated_at)
       SELECT id, $2::jsonb, $3, NOW() FROM completed WHERE true
       ON CONFLICT (user_id) DO UPDATE SET
         goals = EXCLUDED.goals,
         onboarding_skipped = EXCLUDED.onboarding_skipped,
         updated_at = NOW()
       RETURNING *`,
      [auth.userId, JSON.stringify(goals), skipped]
    );

    if (!rows.length) return NextResponse.json({ success: false, error: "Profile unavailable. Please retry." }, { status: 409 });

    return NextResponse.json({ success: true, preferences: rows[0] });
  } catch (err) {
    console.error("[Onboarding Preferences POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to save preferences" }, { status: 500 });
  }
}
