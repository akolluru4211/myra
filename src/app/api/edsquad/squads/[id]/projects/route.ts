import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { getProjectRole, getSquadRole, isValidUuid, logCollabActivity, requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const squadId = params.id;
    const body = await req.json().catch(() => ({}));
    const projectId = body.projectId;
    if (!isValidUuid(squadId) || !isValidUuid(projectId)) {
      return NextResponse.json({ success: false, error: "Valid squadId and projectId required" }, { status: 400 });
    }

    const squadRole = await getSquadRole(squadId, auth.userId);
    const projectRole = await getProjectRole(projectId, auth.userId);
    if ((squadRole !== "owner" && squadRole !== "admin") || (projectRole !== "owner" && projectRole !== "admin")) {
      return NextResponse.json({ success: false, error: "Forbidden: Must be owner/admin of both squad and project" }, { status: 403 });
    }

    const pool = getDbPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`UPDATE public.squads SET linked_project_id = $1::uuid, updated_at = NOW() WHERE id = $2::uuid`, [
        projectId,
        squadId,
      ]);
      await client.query(`UPDATE public.edbuild_projects SET squad_id = $1::uuid, updated_at = NOW() WHERE id = $2::uuid`, [
        squadId,
        projectId,
      ]);
      await client.query(
        `INSERT INTO public.project_members (project_id, user_id, role)
         SELECT $1::uuid, user_id, CASE WHEN role = 'owner' THEN 'owner' ELSE 'member' END
         FROM public.squad_members
         WHERE squad_id = $2::uuid
         ON CONFLICT (project_id, user_id) DO NOTHING`,
        [projectId, squadId]
      );
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    await logCollabActivity("squad", squadId, auth.userId, "project.linked", { projectId });
    return NextResponse.json({ success: true, squadId, projectId });
  } catch (err: any) {
    console.error("[EdSquad Link Project Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to link project" }, { status: 500 });
  }
}
