import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { emitCollabNotification, isValidUuid, logCollabActivity, requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const invitationId = params.id;
    if (!isValidUuid(invitationId)) return NextResponse.json({ success: false, error: "Invalid invitation ID" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const status = body.status;
    if (status !== "accepted" && status !== "declined") {
      return NextResponse.json({ success: false, error: "Status must be 'accepted' or 'declined'" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      const invRes = await client.query(
        `SELECT * FROM public.squad_invitations WHERE id = $1::uuid FOR UPDATE`,
        [invitationId]
      );
      const inv = invRes.rows[0];
      if (!inv) {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: "Invitation not found" }, { status: 404 });
      }
      if (inv.invitee_id !== auth.userId) {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: "Forbidden: Not your invitation" }, { status: 403 });
      }
      if (inv.status !== "pending") {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: `Invitation already ${inv.status}` }, { status: 409 });
      }

      if (status === "accepted") {
        const squadLock = await client.query(
          `SELECT id, name, max_team_size, linked_project_id FROM public.squads WHERE id = $1::uuid FOR UPDATE`,
          [inv.squad_id]
        );
        const squad = squadLock.rows[0];
        const countRes = await client.query(
          `SELECT count(*)::int AS cnt FROM public.squad_members WHERE squad_id = $1::uuid`,
          [inv.squad_id]
        );
        if (countRes.rows[0].cnt >= squad.max_team_size) {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Squad is already at maximum capacity" }, { status: 409 });
        }

        await client.query(
          `INSERT INTO public.squad_members (squad_id, user_id, role) VALUES ($1::uuid, $2::uuid, 'member') ON CONFLICT DO NOTHING`,
          [inv.squad_id, auth.userId]
        );
        await client.query(
          `INSERT INTO public.project_members (project_id, user_id, role, contribution_summary)
           SELECT id, $2::uuid, 'member', $3
           FROM public.edbuild_projects
           WHERE squad_id = $1::uuid OR id = $4::uuid
           ON CONFLICT (project_id, user_id) DO NOTHING`,
          [inv.squad_id, auth.userId, inv.role_title, squad.linked_project_id || null]
        );
      }

      const updRes = await client.query(
        `UPDATE public.squad_invitations SET status = $1, updated_at = NOW() WHERE id = $2::uuid RETURNING *`,
        [status, invitationId]
      );
      await client.query("COMMIT");

      await emitCollabNotification({
        userId: inv.inviter_id,
        type: `squad_invitation_${status}`,
        title: `Squad invitation ${status}`,
        message: `Your squad invitation for ${inv.role_title} was ${status}.`,
        link: `/squads/${inv.squad_id}`,
      });
      if (status === "accepted") {
        await logCollabActivity("squad", inv.squad_id, auth.userId, "member.joined_via_invite", { roleTitle: inv.role_title });
      }

      return NextResponse.json({ success: true, invitation: updRes.rows[0] });
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdSquad Invitation PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to respond to invitation" }, { status: 500 });
  }
}
