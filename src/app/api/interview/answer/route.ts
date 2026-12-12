import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PRACTICE_MODEL, readProjectPracticeContext } from "@/lib/interview/practice-fallback";
import { rateLimit } from "@/lib/rate-limiter";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, sanitizeText, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

interface AnswerEval {
  score: number;
  strengths: string[];
  improvements: string[];
  shouldFollowUp: boolean;
  followUpReason: string;
  briefReaction: string;
}

function isAnswerEvaluation(value: unknown): value is AnswerEval {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<AnswerEval>;
  return typeof result.score === "number" && Number.isFinite(result.score) &&
    result.score >= 0 && result.score <= 100 &&
    Array.isArray(result.strengths) && result.strengths.every(item => typeof item === "string") &&
    Array.isArray(result.improvements) && result.improvements.every(item => typeof item === "string") &&
    typeof result.shouldFollowUp === "boolean" && typeof result.followUpReason === "string" &&
    typeof result.briefReaction === "string" && Boolean(result.briefReaction.trim());
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`interview-ans:${auth.userId}`, { limit: 25, windowMs: 60_000 });
    if (!rl.allowed) return NextResponse.json({ success: false, error: "Rate limit exceeded" }, { status: 429 });

    const body = await req.json().catch(() => ({}));
    const sessionId = body.sessionId;
    if (!isValidUuid(sessionId)) {
      return NextResponse.json({ success: false, error: "Invalid sessionId" }, { status: 400 });
    }

    const questionIndex = Math.max(0, Number(body.questionIndex ?? 0));
    const questionText = sanitizeText(body.questionText || "", 2000);
    const answerText = sanitizeText(body.answerText || "", 10000);
    const isFollowUp = Boolean(body.isFollowUp);
    const durationSeconds = Math.max(0, Number(body.durationSeconds ?? 0));

    if (!questionText || !answerText) {
      return NextResponse.json({ success: false, error: "questionText and answerText are required" }, { status: 400 });
    }

    const { rows: sessRows } = await queryDb<{ id: string; target_role: string; category: string; job_description: string | null }>(
      `SELECT id, target_role, category, job_description FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    const session = sessRows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    const project = readProjectPracticeContext(session.job_description || "");
    const { data: evalData, model } = await runStudioAIJson<AnswerEval>({
      userId: auth.userId,
      module: "interview",
      operation: "evaluate_answer",
      promptVersion: PROMPT_VERSIONS.INTERVIEW_EVALUATE,
      systemPrompt: `Evaluate a candidate's interview response objectively for ${session.target_role} (${session.category}).
${project ? "For this EdBuild answer, name the project and address the recorded individual contribution in the feedback. Score the student's answer on specificity, personal ownership, verification, and outcome. Treat the recorded contribution as context, not proof of claims that the answer does not support." : ""}
Return strict JSON:
{
  "score": 0-100,
  "strengths": ["string"],
  "improvements": ["string"],
  "shouldFollowUp": boolean,
  "followUpReason": "string",
  "briefReaction": "string"
}`,
      prompt: `${wrapUntrustedInput("question", questionText, 2000)}
${wrapUntrustedInput("candidate_answer", answerText, 8000)}
${project ? wrapUntrustedInput("edbuild_project_context", JSON.stringify(project), 600) : ""}
Is Follow-Up: ${isFollowUp}`,
      temperature: 0.3,
      maxTokens: 900,
      validate: isAnswerEvaluation,
    }).catch((error: unknown) => {
      if (!(error instanceof StudioAIUnavailableError)) throw error;
      const contribution = project?.contribution
        ? `Your recorded contribution was “${project.contribution}”`
        : "";
      return {
        model: PRACTICE_MODEL,
        data: {
          score: null, strengths: [],
          improvements: [project
            ? `For ${project.title}, explain what you personally did, one trade-off or obstacle, and how you verified the result.`
            : "Explain what you personally did, one trade-off, and the result you observed."],
          shouldFollowUp: false, followUpReason: "",
          briefReaction: project
            ? [`Answer saved for ${project.title}.`, contribution, "AI scoring is unavailable."].filter(Boolean).join(" ")
            : "Answer saved. Use the practice checklist to review it while AI scoring is unavailable.",
        },
      };
    });

    const clampedScore = evalData.score === null ? null : Math.min(100, Math.max(0, Math.round(Number(evalData.score) || 0)));

    const { rows: ansRows } = await queryDb(
      `INSERT INTO public.interview_answers
       (session_id, user_id, question_index, question_text, answer_text, is_follow_up, duration_seconds, ai_feedback, score)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING *`,
      [
        sessionId,
        auth.userId,
        questionIndex,
        questionText,
        answerText,
        isFollowUp,
        durationSeconds,
        JSON.stringify({ ...evalData, model }),
        clampedScore,
      ]
    );

    await queryDb(
      `INSERT INTO public.interview_transcripts (session_id, user_id, speaker, content, timestamp_ms)
       VALUES ($1::uuid, $2::uuid, 'candidate', $3, $4)`,
      [sessionId, auth.userId, answerText, Date.now()]
    );

    return NextResponse.json({
      success: true,
      answer: ansRows[0],
      evaluation: { ...evalData, score: clampedScore, model },
    });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Interview Answer Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to evaluate answer" }, { status: 500 });
  }
}
