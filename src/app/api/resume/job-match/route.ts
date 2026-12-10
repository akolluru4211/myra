import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { matchResumeToJD, ResumeStructuredContent } from "@/lib/resume/ats-analyzer";
import { isValidUuid, requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const resumeId = body.resumeId;
    const jobDescription = sanitizeText(body.jobDescription || "", 12000);
    const targetRole = sanitizeText(body.targetRole || "", 100);
    if (!jobDescription) {
      return NextResponse.json({ success: false, error: "jobDescription is required" }, { status: 400 });
    }

    let content: ResumeStructuredContent | null = body.content || null;
    if (isValidUuid(resumeId)) {
      const { rows } = await queryDb<{ user_id: string; content: ResumeStructuredContent }>(
        `SELECT user_id, content FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
        [resumeId]
      );
      if (!rows[0]) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
      if (rows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      if (!content) content = rows[0].content;
    }

    if (!content) {
      return NextResponse.json({ success: false, error: "Resume content or resumeId is required" }, { status: 400 });
    }

    const match = matchResumeToJD(content, jobDescription);

    if (isValidUuid(resumeId)) {
      await queryDb(
        `INSERT INTO public.job_match_reports
         (resume_id, user_id, target_role, job_description, match_score, matching_skills, missing_skills, missing_keywords, recommendations)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb)`,
        [
          resumeId,
          auth.userId,
          targetRole,
          jobDescription,
          match.matchScore,
          JSON.stringify(match.matchingSkills),
          JSON.stringify(match.missingKeywords),
          JSON.stringify(match.missingKeywords),
          JSON.stringify(match.recommendations),
        ]
      );
    }

    return NextResponse.json({ success: true, match });
  } catch (err) {
    console.error("[Resume JD Match Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to match job description" }, { status: 500 });
  }
}
