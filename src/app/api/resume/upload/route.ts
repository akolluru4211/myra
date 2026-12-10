import { NextRequest, NextResponse } from "next/server";
import { extractTextFromResumeBuffer, heuristicParseResumeText } from "@/lib/resume/resume-parser";
import { PROMPT_VERSIONS, runStudioAIJson } from "@/lib/ai/studio-ai";
import { requireStudioAuth, wrapUntrustedInput } from "@/lib/studio/studio-auth";
import type { ResumeStructuredContent } from "@/lib/resume/ats-analyzer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData().catch(() => null);
    const file = formData?.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ success: false, error: "Resume file (PDF, DOCX, or TXT) is required" }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: "File exceeds 5MB limit" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const extracted = await extractTextFromResumeBuffer(buffer, file.name, file.type);

    if (extracted.isLikelyScanned) {
      return NextResponse.json(
        {
          success: false,
          error: "SCANNED_PDF",
          message: "This PDF appears to be scanned or image-only with minimal selectable text. Please upload a text-based PDF, DOCX, or TXT file.",
        },
        { status: 422 }
      );
    }

    let structured: ResumeStructuredContent = heuristicParseResumeText(extracted.text);
    let usedAi = false;

    try {
      const { data } = await runStudioAIJson<ResumeStructuredContent>({
        userId: auth.userId,
        module: "resume",
        operation: "parse_resume",
        promptVersion: PROMPT_VERSIONS.RESUME_OPTIMIZE,
        systemPrompt: `Extract structured resume fields ONLY from the provided text. NEVER invent facts, companies, metrics, or dates.
Return JSON matching:
{
  "personalInfo": { "fullName": "", "email": "", "phone": "", "location": "", "linkedin": "", "github": "" },
  "summary": "",
  "education": [{ "institution": "", "degree": "", "year": "", "gpa": "" }],
  "skills": [""],
  "experience": [{ "company": "", "role": "", "duration": "", "bullets": [""] }],
  "internships": [{ "company": "", "role": "", "duration": "", "bullets": [""] }],
  "projects": [{ "name": "", "techStack": [""], "description": "", "bullets": [""] }],
  "certifications": [{ "name": "", "issuer": "", "year": "" }],
  "achievements": [""]
}`,
        prompt: wrapUntrustedInput("uploaded_resume_text", extracted.text, 12000),
        temperature: 0.1,
        maxTokens: 2000,
      });
      structured = data;
      usedAi = true;
    } catch {
      // Keep heuristic extracted content for user review
    }

    return NextResponse.json({
      success: true,
      fileName: file.name,
      fileType: extracted.fileType,
      rawTextPreview: extracted.text.slice(0, 1500),
      structuredContent: structured,
      usedAi,
      notice: "Review and verify all extracted details before saving.",
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to parse resume file" },
      { status: 400 }
    );
  }
}
