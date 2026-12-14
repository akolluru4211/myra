import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const scoreEligible = `s.status = 'completed'
      AND NOT COALESCE(s.metrics @> '{"practice_unscored":true}'::jsonb, false)
      AND NOT EXISTS (SELECT 1 FROM public.interview_answers a
        WHERE a.session_id = s.id AND a.ai_feedback->>'model' = 'project-checklist')`;
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") || 20)));
    const offset = Math.max(0, Number(searchParams.get("offset") || 0));

    const [sessionsRes, statsRes, roadmapsRes] = await Promise.all([
      queryDb(
        `SELECT s.id, s.category, s.target_role, s.experience_level, s.mode, s.duration_minutes,
                s.persona, s.status, CASE WHEN ${scoreEligible} THEN s.overall_score END AS overall_score,
                s.created_at, s.completed_at,
                (SELECT count(*)::int FROM public.interview_answers a WHERE a.session_id = s.id) AS answer_count
         FROM public.interview_sessions s
         WHERE s.user_id = $1::uuid
         ORDER BY s.created_at DESC
         LIMIT $2 OFFSET $3`,
        [auth.userId, limit, offset]
      ),
      queryDb(
        `SELECT
           count(*)::int AS total_sessions,
           count(*) FILTER (WHERE status = 'completed')::int AS completed_sessions,
           ROUND(AVG(s.overall_score) FILTER (WHERE ${scoreEligible}), 1) AS avg_score
         FROM public.interview_sessions s
         WHERE user_id = $1::uuid`,
        [auth.userId]
      ),
      queryDb(
        `SELECT id, session_id, horizon_days, target_role, title, tasks, progress_pct, created_at
         FROM public.improvement_roadmaps
         WHERE user_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT 5`,
        [auth.userId]
      ),
    ]);

    return NextResponse.json({
      success: true,
      sessions: sessionsRes.rows,
      analytics: statsRes.rows[0] || { total_sessions: 0, completed_sessions: 0, avg_score: 0 },
      roadmaps: roadmapsRes.rows,
    });
  } catch (err) {
    console.error("[Interview History Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load interview history" }, { status: 500 });
  }
}
