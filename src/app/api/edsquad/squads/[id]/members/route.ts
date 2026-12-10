import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { getSquadRole, isValidUuid, requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const squadId = params.id;
    if (!isValidUuid(squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });

    const { rows: squadRows } = await queryDb(`SELECT visibility FROM public.squads WHERE id = $1::uuid LIMIT 1`, [squadId]);
    if (!squadRows[0]) return NextResponse.json({ success: false, error: "Squad not found" }, { status: 404 });

    const role = await getSquadRole(squadId, auth.userId);
    if (squadRows[0].visibility === "private" && !role) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const { rows: members } = await queryDb(
      `SELECT sm.*, prof.name, prof.username, prof.avatar_url, prof.headline
       FROM public.squad_members sm
       LEFT JOIN public.profiles prof ON prof.id = sm.user_id
       WHERE sm.squad_id = $1::uuid
       ORDER BY CASE sm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, sm.joined_at ASC`,
      [squadId]
    );
    return NextResponse.json({ success: true, members });
  } catch (err: any) {
    console.error("[EdSquad Members GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load members" }, { status: 500 });
  }
}
