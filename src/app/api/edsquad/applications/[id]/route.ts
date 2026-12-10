import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import {
  emitCollabNotification,
  getSquadRole,
  isValidUuid,
  logCollabActivity,
  requireCollabAuth,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const applicationId = params.id;
    if (!isValidUuid(applicationId)) {
      return NextResponse.json({ success: false, error: "Invalid application ID" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const status = body.status;
    if (!["accepted", "rejected", "withdrawn"].includes(status)) {
      return NextResponse.json({ success: false, error: "Status must be accepted, rejected, or withdrawn" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      const appRes = await client.query(
        `SELECT * FROM public.squad_applications WHERE id = $1::uuid FOR UPDATE`,
        [applicationId]
      );
      const app = appRes.rows[0];
      if (!app || !app.squad_id) {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: "Squad application not found" }, { status: 404 });
      }

      if (status === "withdrawn") {
        if (app.applicant_id !== auth.userId) {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
        }
      } else {
        const role = await getSquadRole(app.squad_id, auth.userId);
        if (role !== "owner" && role !== "admin") {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Forbidden: Only squad owner or admin can decide" }, { status: 403 });
        }
      }

      if (app.status !== "pending") {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: `Application is already ${app.status}` }, { status: 409 });
      }

      if (status === "accepted") {
        // Lock squad row to prevent concurrent over-capacity acceptance
        const squadLock = await client.query(
          `SELECT id, name, max_team_size, linked_project_id FROM public.squads WHERE id = $1::uuid FOR UPDATE`,
          [app.squad_id]
        );
        const squad = squadLock.rows[0];
        const countRes = await client.query(
          `SELECT count(*)::int AS cnt FROM public.squad_members WHERE squad_id = $1::uuid`,
          [app.squad_id]
        );
        if (countRes.rows[0].cnt >= squad.max_team_size) {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Squad has reached maximum team capacity." }, { status: 409 });
        }

        await client.query(
          `INSERT INTO public.squad_members (squad_id, user_id, role)
           VALUES ($1::uuid, $2::uuid, 'member')
           ON CONFLICT (squad_id, user_id) DO NOTHING`,
          [app.squad_id, app.applicant_id]
        );

        // Grant access to any linked EdBuild project
        await client.query(
          `INSERT INTO public.project_members (project_id, user_id, role, contribution_summary)
           SELECT id, $2::uuid, 'member', $3
           FROM public.edbuild_projects
           WHERE squad_id = $1::uuid OR id = $4::uuid
           ON CONFLICT (project_id, user_id) DO NOTHING`,
          [app.squad_id, app.applicant_id, app.role_title, squad.linked_project_id || null]
        );
      }

      const updRes = await client.query(
        `UPDATE public.squad_applications SET status = $1, updated_at = NOW() WHERE id = $2::uuid RETURNING *`,
        [status, applicationId]
      );
      await client.query("COMMIT");

      if (status === "accepted" || status === "rejected") {
        await emitCollabNotification({
          userId: app.applicant_id,
          type: `squad_application_${status}`,
          title: `Squad application ${status}`,
          message: `Your application for ${app.role_title} was ${status}.`,
          link: `/squads/${app.squad_id}`,
          dedupeKey: `squad-app-decision-${applicationId}-${status}`,
        });
      }
      if (status === "accepted") {
        await logCollabActivity("squad", app.squad_id, auth.userId, "member.accepted", {
          memberId: app.applicant_id,
          roleTitle: app.role_title,
        });
      }

      return NextResponse.json({ success: true, application: updRes.rows[0] });
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdSquad Application PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to process application" }, { status: 500 });
  }
}
