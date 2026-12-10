import { NextRequest, NextResponse } from "next/server";
import { UniversalAI } from "@/lib/ai/universal-ai";
import { getProjectRole, isValidUuid, requireCollabAuth, sanitizeText } from "@/lib/collab/collab-server";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`edbuild-ai:${auth.userId}:${getClientIp(req)}`, { limit: 15, windowMs: 60_000 });
    if (!rl.allowed) return NextResponse.json({ success: false, error: "Rate limit exceeded" }, { status: 429 });

    const hasProvider = Boolean(
      process.env.ANTHROPIC_API_KEY ||
        process.env.GEMINI_API_KEY ||
        process.env.GOOGLE_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.OPENROUTER_API_KEY
    );
    if (!hasProvider) {
      return NextResponse.json(
        { success: false, error: "AI provider is not configured on this server. Add an API key to use AI planning." },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = sanitizeText(body.action || "roadmap", 40);
    const projectId = body.projectId;
    if (projectId) {
      if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });
      const role = await getProjectRole(projectId, auth.userId);
      if (!role) return NextResponse.json({ success: false, error: "Forbidden: Not authorized for this project" }, { status: 403 });
    }

    const projectName = sanitizeText(body.projectName, 140);
    const description = sanitizeText(body.description, 1000);
    const category = sanitizeText(body.category || "Software", 60);

    const prompt = `Action: ${action}
Category: ${category}
Project Name: ${projectName || "Untitled Student Project"}
Context: ${description || "Student-built project"}

Return strict JSON with keys:
{
  "refinedProblemStatement": "string",
  "suggestedTechStack": ["string"],
  "suggestedMilestones": [{"title": "string", "description": "string"}],
  "suggestedTasks": [{"title": "string", "priority": "low|medium|high"}],
  "summary": "string"
}`;

    const result = await UniversalAI.complete({
      systemPrompt: "You are an EdWorld Co. Senior Engineering & Research Advisor. Respond with concise, actionable JSON only.",
      prompt,
      temperature: 0.4,
      maxTokens: 1200,
      responseFormat: "json",
      allowLocalFallback: false,
    });

    const cleaned = result.text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/, "").replace(/\s*```$/, "");
    let parsed: any = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return NextResponse.json({ success: false, error: "AI returned non-JSON output. Please retry." }, { status: 502 });
    }

    return NextResponse.json({ success: true, data: parsed, model: result.model, requiresReview: true });
  } catch (err: any) {
    console.error("[EdBuild AI Error]:", err);
    return NextResponse.json({ success: false, error: err?.message || "AI service unavailable" }, { status: 503 });
  }
}
