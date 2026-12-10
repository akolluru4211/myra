import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { rateLimit } from "@/lib/rate-limiter";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, sanitizeText, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`resume-opt:${auth.userId}`, { limit: 15, windowMs: 60_000 });
    if (!rl.allowed) return NextResponse.json({ success: false, error: "Rate limit exceeded" }, { status: 429 });

    const body = await req.json().catch(() => ({}));
    const action = sanitizeText(body.action || "optimize", 40); // 'summary' | 'bullet_points' | 'cover_letter' | 'optimize'
    const targetRole = sanitizeText(body.targetRole || "Software Engineer", 100);
    const jobDescription = sanitizeText(body.jobDescription || "", 6000);
    const resumeId = body.resumeId;
    let content = body.content;

    if (isValidUuid(resumeId)) {
      const { rows } = await queryDb<{ user_id: string; content: unknown }>(
        `SELECT user_id, content FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
        [resumeId]
      );
      if (!rows[0]) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
      if (rows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      if (!content) content = rows[0].content;
    }

    if (!content) return NextResponse.json({ success: false, error: "Resume content is required" }, { status: 400 });

    const { data, model } = await runStudioAIJson<{
      suggestedSummary?: string;
      improvedBullets?: { original: string; suggested: string; rationale: string }[];
      coverLetter?: string;
      grammarFixes?: string[];
    }>({
      userId: auth.userId,
      module: "resume",
      operation: action,
      promptVersion: PROMPT_VERSIONS.RESUME_OPTIMIZE,
      systemPrompt: `You are an ethical ATS Resume Editor. Improve clarity, action verbs, and STAR phrasing WITHOUT inventing any numbers, percentages, degrees, employers, or skills not present in the source resume.
Return strict JSON:
{
  "suggestedSummary": "string",
  "improvedBullets": [{ "original": "string", "suggested": "string", "rationale": "string" }],
  "coverLetter": "string (only if action is cover_letter)",
  "grammarFixes": ["string"]
}`,
      prompt: `Action: ${action}\nTarget Role: ${targetRole}\n${jobDescription ? wrapUntrustedInput("job_description", jobDescription, 5000) : ""}\n${wrapUntrustedInput("resume_json", JSON.stringify(content), 8000)}`,
      temperature: 0.3,
      maxTokens: 1600,
    });

    return NextResponse.json({
      success: true,
      suggestions: data,
      model,
      requiresApproval: true,
    });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Resume Optimize Error]:", err);
    return NextResponse.json({ success: false, error: "Resume optimization failed" }, { status: 500 });
  }
}
