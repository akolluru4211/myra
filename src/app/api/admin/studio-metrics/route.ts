import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export const dynamic = "force-dynamic";

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN", "FOUNDER", "EXECUTIVE", "SUPPORT"]);

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAuthenticatedUser(req);
    if (!auth?.userId) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    let isAuthorized = Boolean(auth.role && ADMIN_ROLES.has(auth.role.toUpperCase()));
    if (!isAuthorized) {
      const { rows: profRows } = await queryDb<{ role: string | null; is_admin: boolean | null }>(
        `SELECT role, is_admin FROM public.profiles WHERE id = $1::uuid LIMIT 1`,
        [auth.userId]
      );
      const prof = profRows[0];
      const r = (prof?.role || "").toUpperCase();
      if (prof?.is_admin || ADMIN_ROLES.has(r)) isAuthorized = true;
    }
    if (!isAuthorized) return NextResponse.json({ success: false, error: "Forbidden: Admin access required" }, { status: 403 });

    const { rows } = await queryDb(
      `SELECT
        (SELECT count(*)::int FROM public.interview_sessions) AS total_interviews,
        (SELECT count(*)::int FROM public.interview_sessions WHERE status = 'completed') AS completed_interviews,
        (SELECT count(*)::int FROM public.resumes) AS resumes_created,
        (SELECT count(*)::int FROM public.resume_analyses) AS resume_analyses,
        (SELECT COALESCE(SUM(export_count), 0)::int FROM public.resumes) AS resume_exports,
        (SELECT count(*)::int FROM public.project_documents) AS projects_documented,
        (SELECT count(*)::int FROM public.project_documents WHERE is_published = true) AS published_projects,
        (SELECT count(*)::int FROM public.ai_usage_logs) AS ai_requests,
        (SELECT count(*)::int FROM public.ai_usage_logs WHERE status != 'success') AS ai_failed_requests,
        (SELECT COALESCE(ROUND(SUM(estimated_cost_usd)::numeric, 4), 0) FROM public.ai_usage_logs) AS ai_total_cost_usd,
        (SELECT count(DISTINCT user_id)::int FROM public.ai_usage_logs WHERE created_at >= NOW() - INTERVAL '7 days') AS weekly_active_ai_users`
    );

    const m = rows[0] || {};
    const totalInt = Number(m.total_interviews || 0);
    const compInt = Number(m.completed_interviews || 0);
    const completionRate = totalInt > 0 ? Math.round((compInt / totalInt) * 100) : 0;

    return NextResponse.json({
      success: true,
      metrics: { ...m, interview_completion_rate: completionRate },
    });
  } catch (err) {
    console.error("[Admin Studio Metrics Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load studio metrics" }, { status: 500 });
  }
}
