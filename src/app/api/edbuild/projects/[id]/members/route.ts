import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { getProjectRole, isValidUuid, requireCollabAuth, sanitizeText } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: proj } = await queryDb(`SELECT visibility FROM public.edbuild_projects WHERE id = $1::uuid LIMIT 1`, [projectId]);
    if (!proj[0]) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    const role = await getProjectRole(projectId, auth.userId);
    if (proj[0].visibility === "private" && !role) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const { rows: members } = await queryDb(
      `SELECT pm.*, prof.name, prof.username, prof.avatar_url, prof.headline
       FROM public.project_members pm
       LEFT JOIN public.profiles prof ON prof.id = pm.user_id
       WHERE pm.project_id = $1::uuid
       ORDER BY CASE pm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, pm.joined_at ASC`,
      [projectId]
    );

    return NextResponse.json({ success: true, members });
  } catch (err: any) {
    console.error("[EdBuild Members GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load members" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden: Not a project member" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const contributionSummary = sanitizeText(body.contributionSummary ?? body.contribution_summary, 500);
    const targetUserId = isValidUuid(body.userId) && (role === "owner" || role === "admin") ? body.userId : auth.userId;

    const { rows } = await queryDb(
      `UPDATE public.project_members SET contribution_summary = $1 WHERE project_id = $2::uuid AND user_id = $3::uuid RETURNING *`,
      [contributionSummary, projectId, targetUserId]
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Member not found" }, { status: 404 });

    return NextResponse.json({ success: true, member: rows[0] });
  } catch (err: any) {
    console.error("[EdBuild Members PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update contribution" }, { status: 500 });
  }
}
