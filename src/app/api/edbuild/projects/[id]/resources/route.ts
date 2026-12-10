import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  getProjectRole,
  isValidUuid,
  logCollabActivity,
  requireCollabAuth,
  sanitizeHttpsUrl,
  sanitizeText,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const { rows: resources } = await queryDb(
      `SELECT r.*, prof.name AS added_by_name
       FROM public.project_resources r
       LEFT JOIN public.profiles prof ON prof.id = r.added_by
       WHERE r.project_id = $1::uuid
       ORDER BY r.created_at DESC`,
      [projectId]
    );
    return NextResponse.json({ success: true, resources });
  } catch (err: any) {
    console.error("[EdBuild Resources GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load resources" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const title = sanitizeText(body.title, 180);
    const url = sanitizeHttpsUrl(body.url);
    const resourceType = sanitizeText(body.resourceType ?? body.resource_type ?? "link", 40) || "link";

    if (title.length < 2 || !url) {
      return NextResponse.json({ success: false, error: "Valid resource title and https URL are required" }, { status: 400 });
    }

    const { rows } = await queryDb(
      `INSERT INTO public.project_resources (project_id, title, url, resource_type, added_by)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid) RETURNING *`,
      [projectId, title, url, resourceType, auth.userId]
    );
    await logCollabActivity("project", projectId, auth.userId, "resource.added", { title, resourceType });

    return NextResponse.json({ success: true, resource: rows[0] }, { status: 201 });
  } catch (err: any) {
    console.error("[EdBuild Resources POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to add resource" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    const resourceId = req.nextUrl.searchParams.get("resourceId");
    if (!isValidUuid(projectId) || !isValidUuid(resourceId)) {
      return NextResponse.json({ success: false, error: "Invalid ID" }, { status: 400 });
    }

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    await queryDb(`DELETE FROM public.project_resources WHERE id = $1::uuid AND project_id = $2::uuid`, [
      resourceId,
      projectId,
    ]);
    return NextResponse.json({ success: true, deletedId: resourceId });
  } catch (err: any) {
    console.error("[EdBuild Resources DELETE Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to remove resource" }, { status: 500 });
  }
}
