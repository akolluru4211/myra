import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const resumeId = body.resumeId;
    if (!isValidUuid(resumeId)) return NextResponse.json({ success: false, error: "Invalid resumeId" }, { status: 400 });

    const { rows } = await queryDb(
      `SELECT * FROM public.resumes WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [resumeId, auth.userId]
    );
    const src = rows[0];
    if (!src) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });

    const { rows: inserted } = await queryDb(
      `INSERT INTO public.resumes (user_id, title, target_role, template_id, last_ats_score, content)
       VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb)
       RETURNING *`,
      [auth.userId, `${src.title} (Copy)`, src.target_role, src.template_id, src.last_ats_score, JSON.stringify(src.content)]
    );

    return NextResponse.json({ success: true, resume: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("[Resume Duplicate Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to duplicate resume" }, { status: 500 });
  }
}
