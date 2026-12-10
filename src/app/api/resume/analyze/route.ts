import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { analyzeResumeATS, ResumeStructuredContent } from "@/lib/resume/ats-analyzer";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const resumeId = body.resumeId;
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

    if (!content || typeof content !== "object") {
      return NextResponse.json({ success: false, error: "Resume content or resumeId is required" }, { status: 400 });
    }

    const analysis = analyzeResumeATS(content);

    if (isValidUuid(resumeId)) {
      await queryDb(
        `UPDATE public.resumes SET last_ats_score = $1, updated_at = NOW() WHERE id = $2::uuid`,
        [analysis.overallScore, resumeId]
      );
      await queryDb(
        `INSERT INTO public.resume_analyses
         (resume_id, user_id, job_description, match_score, missing_keywords, improvements, breakdown, readability_score, disclaimer)
         VALUES ($1::uuid, $2::uuid, '', $3, '[]'::jsonb, $4::jsonb, $5::jsonb, $6, $7)`,
        [
          resumeId,
          auth.userId,
          analysis.overallScore,
          JSON.stringify(analysis.improvements),
          JSON.stringify(analysis.breakdown),
          analysis.readabilityScore,
          analysis.disclaimer,
        ]
      );
    }

    return NextResponse.json({ success: true, analysis });
  } catch (err) {
    console.error("[Resume Analyze Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to analyze resume" }, { status: 500 });
  }
}
