import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, sanitizeText, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const sessionId = body.sessionId;
    if (!isValidUuid(sessionId)) {
      return NextResponse.json({ success: false, error: "Invalid sessionId" }, { status: 400 });
    }

    const questionText = sanitizeText(body.questionText || "", 2000);
    const answerText = sanitizeText(body.answerText || "", 8000);
    if (!questionText || !answerText) {
      return NextResponse.json({ success: false, error: "questionText and answerText are required" }, { status: 400 });
    }

    const { rows: sessRows } = await queryDb<{ target_role: string; persona: string }>(
      `SELECT target_role, persona FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    const session = sessRows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    const { data, model } = await runStudioAIJson<{ followUpQuestion: string; reason: string }>({
      userId: auth.userId,
      module: "interview",
      operation: "follow_up",
      promptVersion: PROMPT_VERSIONS.INTERVIEW_QUESTION,
      systemPrompt: `You are an AI simulation of ${session.persona} interviewing for ${session.target_role}. Generate ONE specific contextual follow-up question probing a detail or trade-off from the candidate's answer. Return JSON: { "followUpQuestion": "string", "reason": "string" }`,
      prompt: `${wrapUntrustedInput("original_question", questionText, 2000)}
${wrapUntrustedInput("candidate_answer", answerText, 6000)}`,
      temperature: 0.4,
      maxTokens: 500,
    });

    await queryDb(
      `INSERT INTO public.interview_transcripts (session_id, user_id, speaker, content, timestamp_ms)
       VALUES ($1::uuid, $2::uuid, 'ai_interviewer', $3, $4)`,
      [sessionId, auth.userId, data.followUpQuestion, Date.now()]
    );

    return NextResponse.json({ success: true, followUpQuestion: data.followUpQuestion, reason: data.reason, model });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Interview Follow-Up Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to generate follow-up" }, { status: 500 });
  }
}
