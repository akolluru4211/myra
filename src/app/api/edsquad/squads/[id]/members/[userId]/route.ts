import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { getSquadRole, isValidUuid, logCollabActivity, requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string; userId: string } }
) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id: squadId, userId: targetUserId } = params;
    if (!isValidUuid(squadId) || !isValidUuid(targetUserId)) {
      return NextResponse.json({ success: false, error: "Invalid ID" }, { status: 400 });
    }

    const actorRole = await getSquadRole(squadId, auth.userId);
    if (actorRole !== "owner") {
      return NextResponse.json({ success: false, error: "Forbidden: Only the squad owner can change member roles" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    if (body.role !== "admin" && body.role !== "member") {
      return NextResponse.json({ success: false, error: "Role must be 'admin' or 'member'" }, { status: 400 });
    }

    const { rows } = await queryDb(
      `UPDATE public.squad_members SET role = $1 WHERE squad_id = $2::uuid AND user_id = $3::uuid AND role <> 'owner' RETURNING *`,
      [body.role, squadId, targetUserId]
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Member not found or cannot demote owner" }, { status: 404 });

    await logCollabActivity("squad", squadId, auth.userId, "member.role_updated", { targetUserId, role: body.role });
    return NextResponse.json({ success: true, member: rows[0] });
  } catch (err: any) {
    console.error("[EdSquad Member PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update role" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string; userId: string } }
) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id: squadId, userId: targetUserId } = params;
    if (!isValidUuid(squadId) || !isValidUuid(targetUserId)) {
      return NextResponse.json({ success: false, error: "Invalid ID" }, { status: 400 });
    }

    const actorRole = await getSquadRole(squadId, auth.userId);
    const isSelfLeave = auth.userId === targetUserId;
    if (!isSelfLeave && actorRole !== "owner" && actorRole !== "admin") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const targetRole = await getSquadRole(squadId, targetUserId);
    if (targetRole === "owner") {
      return NextResponse.json({ success: false, error: "Squad owner cannot be removed" }, { status: 400 });
    }

    await queryDb(`DELETE FROM public.squad_members WHERE squad_id = $1::uuid AND user_id = $2::uuid`, [
      squadId,
      targetUserId,
    ]);
    await logCollabActivity("squad", squadId, auth.userId, isSelfLeave ? "member.left" : "member.removed", { targetUserId });
    return NextResponse.json({ success: true, removedUserId: targetUserId });
  } catch (err: any) {
    console.error("[EdSquad Member DELETE Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to remove member" }, { status: 500 });
  }
}
