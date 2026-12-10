import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { analyzeResumeATS } from "@/lib/resume/ats-analyzer";
import { isValidUuid, requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    const { rows } = await queryDb(`SELECT * FROM public.resumes WHERE id = $1::uuid LIMIT 1`, [params.id]);
    const resume = rows[0];
    if (!resume) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
    if (resume.user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    return NextResponse.json({ success: true, resume });
  } catch (err) {
    console.error("[Resume Get Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load resume" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    const { rows: existingRows } = await queryDb(
      `SELECT * FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    const existing = existingRows[0];
    if (!existing) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
    if (existing.user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const title = body.title !== undefined ? sanitizeText(body.title, 120) : existing.title;
    const targetRole = body.targetRole !== undefined ? sanitizeText(body.targetRole, 100) : existing.target_role;
    const templateId = body.templateId !== undefined ? sanitizeText(body.templateId, 50) : existing.template_id;
    const content = body.content && typeof body.content === "object" ? body.content : existing.content;

    const ats = analyzeResumeATS(content);

    const { rows: updated } = await queryDb(
      `UPDATE public.resumes
       SET title = $1, target_role = $2, template_id = $3, content = $4::jsonb, last_ats_score = $5, updated_at = NOW()
       WHERE id = $6::uuid
       RETURNING *`,
      [title, targetRole, templateId, JSON.stringify(content), ats.overallScore, params.id]
    );

    if (body.saveVersion !== false) {
      const { rows: vRows } = await queryDb<{ max_v: number }>(
        `SELECT COALESCE(MAX(version_number), 0)::int AS max_v FROM public.resume_versions WHERE resume_id = $1::uuid`,
        [params.id]
      );
      const nextV = (vRows[0]?.max_v ?? 0) + 1;
      await queryDb(
        `INSERT INTO public.resume_versions (resume_id, user_id, version_number, title, target_role, template_id, content, change_note)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::jsonb, $8)`,
        [
          params.id,
          auth.userId,
          nextV,
          title,
          targetRole,
          templateId,
          JSON.stringify(content),
          sanitizeText(body.changeNote || "Saved update", 120),
        ]
      );
    }

    return NextResponse.json({ success: true, resume: updated[0], atsScore: ats.overallScore });
  } catch (err) {
    console.error("[Resume Patch Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update resume" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    const { rows } = await queryDb<{ id: string }>(
      `DELETE FROM public.resumes WHERE id = $1::uuid AND user_id = $2::uuid RETURNING id`,
      [params.id, auth.userId]
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Resume not found or forbidden" }, { status: 404 });

    return NextResponse.json({ success: true, deletedId: rows[0].id });
  } catch (err) {
    console.error("[Resume Delete Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to delete resume" }, { status: 500 });
  }
}
