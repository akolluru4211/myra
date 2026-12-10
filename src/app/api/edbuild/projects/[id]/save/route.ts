import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: exists } = await queryDb(
      `SELECT 1 FROM public.saved_projects WHERE user_id = $1::uuid AND project_id = $2::uuid LIMIT 1`,
      [auth.userId, projectId]
    );

    if (exists.length > 0) {
      await queryDb(`DELETE FROM public.saved_projects WHERE user_id = $1::uuid AND project_id = $2::uuid`, [
        auth.userId,
        projectId,
      ]);
      return NextResponse.json({ success: true, saved: false });
    }

    await queryDb(
      `INSERT INTO public.saved_projects (user_id, project_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`,
      [auth.userId, projectId]
    );
    return NextResponse.json({ success: true, saved: true });
  } catch (err: any) {
    console.error("[EdBuild Save POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to toggle saved project" }, { status: 500 });
  }
}
