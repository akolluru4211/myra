import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { analyzeResumeATS, ResumeStructuredContent } from "@/lib/resume/ats-analyzer";
import { requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const title = sanitizeText(body.title || "Untitled Resume", 120);
    const targetRole = sanitizeText(body.targetRole || "Software Engineer", 100);
    const templateId = sanitizeText(body.templateId || "fresher", 50);
    const sourceFileName = body.sourceFileName ? sanitizeText(body.sourceFileName, 160) : null;
    const content: ResumeStructuredContent = body.content && typeof body.content === "object"
      ? body.content
      : {
          personalInfo: { fullName: "", email: auth.email || "", phone: "", location: "" },
          summary: "",
          education: [],
          skills: [],
          experience: [],
          internships: [],
          projects: [],
          certifications: [],
          achievements: [],
        };

    const ats = analyzeResumeATS(content);

    const { rows } = await queryDb<{ id: string }>(
      `INSERT INTO public.resumes (user_id, title, target_role, template_id, last_ats_score, source_file_name, content)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING *`,
      [auth.userId, title, targetRole, templateId, ats.overallScore, sourceFileName, JSON.stringify(content)]
    );

    const resume = rows[0];
    await queryDb(
      `INSERT INTO public.resume_versions (resume_id, user_id, version_number, title, target_role, template_id, content, change_note)
       VALUES ($1::uuid, $2::uuid, 1, $3, $4, $5, $6::jsonb, 'Initial version')`,
      [resume.id, auth.userId, title, targetRole, templateId, JSON.stringify(content)]
    );

    return NextResponse.json({ success: true, resume }, { status: 201 });
  } catch (err) {
    console.error("[Resume Create Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create resume" }, { status: 500 });
  }
}
