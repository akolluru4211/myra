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
      if (prof?.is_admin || ADMIN_ROLES.has(r)) {
        isAuthorized = true;
      }
    }
    if (!isAuthorized) {
      return NextResponse.json({ success: false, error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const { rows } = await queryDb(
      `SELECT
        (SELECT count(*)::int FROM public.edbuild_projects) AS total_projects,
        (SELECT count(*)::int FROM public.edbuild_projects WHERE stage <> 'Launch') AS active_projects,
        (SELECT count(*)::int FROM public.edbuild_projects WHERE stage = 'Launch') AS completed_projects,
        (SELECT count(*)::int FROM public.squads) AS total_squads,
        (SELECT count(*)::int FROM public.squads WHERE visibility = 'public') AS active_squads,
        (SELECT count(*)::int FROM public.squad_applications) AS total_applications,
        (SELECT count(*)::int FROM public.squad_applications WHERE status = 'accepted') AS successful_formations,
        (SELECT count(DISTINCT entity_id)::int FROM public.collab_activity_logs WHERE created_at > NOW() - INTERVAL '7 days') AS weekly_returning_teams,
        (SELECT count(*)::int FROM public.project_feedback WHERE jsonb_array_length(COALESCE(replies, '[]'::jsonb)) > 0) AS repeat_feedback_exchanges`
    );

    return NextResponse.json({ success: true, metrics: rows[0] || {} });
  } catch (err: any) {
    console.error("[Admin Collab Metrics Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load collaboration metrics" }, { status: 500 });
  }
}
