import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const [prefsRes, projectsRes, eventsRes, notifRes, squadsRes, resumesRes] = await Promise.all([
      queryDb(`SELECT goals, onboarding_skipped FROM public.student_preferences WHERE user_id = $1::uuid LIMIT 1`, [
        auth.userId,
      ]),
      queryDb(
        `SELECT p.id, p.name, p.category, p.stage, p.progress_pct
         FROM public.edbuild_projects p
         JOIN public.project_members pm ON pm.project_id = p.id
         WHERE pm.user_id = $1::uuid
         ORDER BY p.updated_at DESC
         LIMIT 4`,
        [auth.userId]
      ),
      queryDb(
        `SELECT id, title, organizer, category, prize_pool, registration_deadline
         FROM public.events
         ORDER BY featured DESC, display_order ASC
         LIMIT 4`
      ),
      queryDb(
        `SELECT id, type, title, message, link, is_read, created_at
         FROM public.user_notifications
         WHERE user_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT 5`,
        [auth.userId]
      ),
      queryDb(
        `SELECT s.id, s.name, s.purpose
         FROM public.squads s
         JOIN public.squad_members sm ON sm.squad_id = s.id
         WHERE sm.user_id = $1::uuid
         ORDER BY s.updated_at DESC
         LIMIT 3`,
        [auth.userId]
      ),
      queryDb(
        `SELECT id, title, target_role, last_ats_score
         FROM public.resumes
         WHERE user_id = $1::uuid
         ORDER BY updated_at DESC
         LIMIT 2`,
        [auth.userId]
      ),
    ]);

    return NextResponse.json({
      success: true,
      today: {
        goals: prefsRes.rows[0]?.goals || [],
        onboardingSkipped: prefsRes.rows[0]?.onboarding_skipped || false,
        projects: projectsRes.rows,
        upcomingEvents: eventsRes.rows,
        notifications: notifRes.rows,
        squads: squadsRes.rows,
        resumes: resumesRes.rows,
        // Honest Phase 2 placeholders (no invented attendance/timetable records)
        attendance: null,
        timetable: [],
      },
    });
  } catch (err) {
    console.error("[Dashboard Today Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load EdToday" }, { status: 500 });
  }
}
