import { NextRequest, NextResponse } from "next/server";
import { UniversalAI } from "@/lib/ai/universal-ai";
import { getSquadRole, isValidUuid, requireCollabAuth, sanitizeStringArray, sanitizeText } from "@/lib/collab/collab-server";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`edsquad-ai:${auth.userId}:${getClientIp(req)}`, { limit: 15, windowMs: 60_000 });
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
        { success: false, error: "AI provider is not configured on this server." },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    if (body.squadId) {
      if (!isValidUuid(body.squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });
      const role = await getSquadRole(body.squadId, auth.userId);
      if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const squadName = sanitizeText(body.squadName, 140);
    const purpose = sanitizeText(body.purpose || "Hackathons", 60);
    const currentSkills = sanitizeStringArray(body.currentSkills, 15, 40);

    const prompt = `Squad: ${squadName || "Student Collaboration Squad"}
Purpose: ${purpose}
Existing Skills: ${currentSkills.join(", ") || "None specified yet"}

Return strict JSON:
{
  "missingSkills": ["string"],
  "suggestedRoles": ["string"],
  "recruitmentPitch": "string",
  "collaborationTips": ["string"]
}`;

    const result = await UniversalAI.complete({
      systemPrompt: "You are an EdWorld Co. Team Formation Advisor. Return concise JSON only.",
      prompt,
      temperature: 0.4,
      maxTokens: 900,
      responseFormat: "json",
      allowLocalFallback: false,
    });

    const cleaned = result.text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/, "").replace(/\s*```$/, "");
    let parsed: any = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return NextResponse.json({ success: false, error: "AI returned invalid JSON" }, { status: 502 });
    }

    return NextResponse.json({ success: true, data: parsed, model: result.model, requiresReview: true });
  } catch (err: any) {
    console.error("[EdSquad AI Error]:", err);
    return NextResponse.json({ success: false, error: err?.message || "AI service unavailable" }, { status: 503 });
  }
}
