import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  emitCollabNotification,
  getSquadRole,
  isValidUuid,
  requireCollabAuth,
  sanitizeText,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const squadId = params.id;
    if (!isValidUuid(squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });

    const role = await getSquadRole(squadId, auth.userId);
    if (role !== "owner" && role !== "admin") {
      return NextResponse.json({ success: false, error: "Forbidden: Only squad owner or admin can send invitations" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const inviteeId = body.inviteeId ?? body.userId;
    if (!isValidUuid(inviteeId)) {
      return NextResponse.json({ success: false, error: "Valid inviteeId is required" }, { status: 400 });
    }
    if (inviteeId === auth.userId) {
      return NextResponse.json({ success: false, error: "Cannot invite yourself" }, { status: 400 });
    }

    const existingMember = await getSquadRole(squadId, inviteeId);
    if (existingMember) {
      return NextResponse.json({ success: false, error: "User is already a member of this squad" }, { status: 409 });
    }

    const { rows: squadRows } = await queryDb<{ name: string }>(`SELECT name FROM public.squads WHERE id = $1::uuid LIMIT 1`, [
      squadId,
    ]);
    if (!squadRows[0]) return NextResponse.json({ success: false, error: "Squad not found" }, { status: 404 });

    const roleTitle = sanitizeText(body.roleTitle ?? body.role_title ?? "Member", 80) || "Member";
    const message = sanitizeText(body.message, 600);

    try {
      const { rows } = await queryDb(
        `INSERT INTO public.squad_invitations (squad_id, inviter_id, invitee_id, role_title, message, status)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'pending')
         RETURNING *`,
        [squadId, auth.userId, inviteeId, roleTitle, message]
      );

      await emitCollabNotification({
        userId: inviteeId,
        type: "squad_invitation",
        title: `Invitation to join ${squadRows[0].name}`,
        message: `You were invited as ${roleTitle}.`,
        link: "/squads",
        dedupeKey: `squad-invite-${rows[0].id}`,
      });

      return NextResponse.json({ success: true, invitation: rows[0] }, { status: 201 });
    } catch (dbErr: any) {
      if (dbErr?.code === "23505") {
        return NextResponse.json({ success: false, error: "An active invitation is already pending for this user." }, { status: 409 });
      }
      throw dbErr;
    }
  } catch (err: any) {
    console.error("[EdSquad Invitations POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to send invitation" }, { status: 500 });
  }
}
