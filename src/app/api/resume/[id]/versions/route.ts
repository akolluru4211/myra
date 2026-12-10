import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    const { rows: rRows } = await queryDb<{ user_id: string }>(
      `SELECT user_id FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    if (!rRows[0]) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
    if (rRows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const { rows } = await queryDb(
      `SELECT id, version_number, title, target_role, template_id, change_note, created_at
       FROM public.resume_versions
       WHERE resume_id = $1::uuid
       ORDER BY version_number DESC
       LIMIT 30`,
      [params.id]
    );

    return NextResponse.json({ success: true, versions: rows });
  } catch (err) {
    console.error("[Resume Versions Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load versions" }, { status: 500 });
  }
}
