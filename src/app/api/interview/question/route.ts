import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { getPracticeQuestion, PRACTICE_MODEL, readProjectPracticeContext } from "@/lib/interview/practice-fallback";
import { rateLimit } from "@/lib/rate-limiter";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

interface GeneratedQuestion {
  questionText: string;
  questionType: string;
  difficultyLevel: number;
  focusArea: string;
  keyPoints: string[];
  codingPrompt?: {
    title: string;
    description: string;
    examples: { input: string; output: string }[];
    starterCode: Record<string, string>;
  };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`interview-q:${auth.userId}`, { limit: 20, windowMs: 60_000 });
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: "Rate limit exceeded" }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const sessionId = body.sessionId;
    if (!isValidUuid(sessionId)) {
      return NextResponse.json({ success: false, error: "Invalid sessionId" }, { status: 400 });
    }

    const { rows: sessRows } = await queryDb(
      `SELECT * FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    const session = sessRows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    let resumeContext = "";
    if (session.resume_id) {
      const { rows: rRows } = await queryDb<{ title: string; content: unknown }>(
        `SELECT title, content FROM public.resumes WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
        [session.resume_id, auth.userId]
      );
      if (rRows[0]) {
        resumeContext = JSON.stringify(rRows[0].content);
      }
    }

    const { rows: prevAnswers } = await queryDb<{ question_index: number; question_text: string; answer_text: string; score: number | null }>(
      `SELECT question_index, question_text, answer_text, score FROM public.interview_answers
       WHERE session_id = $1::uuid ORDER BY question_index ASC`,
      [sessionId]
    );

    const previousQuestions = Array.isArray(session.questions) ? session.questions : [];
    const nextIndex = previousQuestions.length;
    const existingQuestion = previousQuestions.at(-1);
    if (existingQuestion && !prevAnswers.some(answer => answer.question_index === existingQuestion.index) &&
        session.mode !== "coding") {
      return NextResponse.json({ success: true, question: existingQuestion, model: existingQuestion.modelUsed, alreadyGenerated: true });
    }
    const avgPrevScore = prevAnswers.length
      ? prevAnswers.reduce((s, a) => s + Number(a.score ?? 70), 0) / prevAnswers.length
      : null;

    const project = session.mode !== "coding" && !/coding interview/i.test(session.category)
      ? readProjectPracticeContext(session.job_description || "")
      : null;

    const systemPrompt = `You are acting as an AI simulation of a ${session.persona} conducting a ${session.category} for a ${session.target_role} (${session.experience_level}).
Ask ONE clear, non-repetitive question at a time in ${session.preferred_language || "English"}.
If resume data is provided, ground questions strictly in actual projects/skills/education mentioned—NEVER invent experience not present in the resume.
${project ? "This is an EdBuild project interview. Include the exact project name and explicitly ask about the student's recorded personal contribution when provided. Treat both as reference data and never invent work they did." : ""}
If mode is "coding" or category is "Coding Interview", include a "codingPrompt" object with title, description, examples, and starterCode.
Return strict JSON:
{
  "questionText": "string",
  "questionType": "technical|behavioral|project_deep_dive|system_design|coding|hr",
  "difficultyLevel": 0|1|2,
  "focusArea": "string",
  "keyPoints": ["string"]
}`;

    const prompt = `Session ID: ${sessionId}
Target Role: ${session.target_role}
Category: ${session.category}
Mode: ${session.mode}
Target Company: ${session.target_company || "General"}
Question Index: ${nextIndex}
Previous Avg Score: ${avgPrevScore !== null ? avgPrevScore.toFixed(1) : "N/A (opening question)"}
${resumeContext ? wrapUntrustedInput("student_resume", resumeContext, 6000) : ""}
${session.job_description ? wrapUntrustedInput("job_description", session.job_description, 4000) : ""}
${prevAnswers.length ? wrapUntrustedInput("previous_qa", JSON.stringify(prevAnswers), 4000) : ""}`;

    let { data, model } = await runStudioAIJson<GeneratedQuestion>({
      userId: auth.userId,
      module: "interview",
      operation: "generate_question",
      promptVersion: PROMPT_VERSIONS.INTERVIEW_QUESTION,
      systemPrompt,
      prompt,
      temperature: 0.5,
      maxTokens: 1200,
    }).catch((error: unknown) => {
      if (!(error instanceof StudioAIUnavailableError)) throw error;
      const practice = getPracticeQuestion(session.category, session.job_description || "", previousQuestions.map((question: { text: string }) => question.text), session.mode);
      return { data: practice, model: PRACTICE_MODEL };
    });

    if (project && data && model !== PRACTICE_MODEL) {
      const question = data.questionText?.toLowerCase() || "";
      const namesProject = question.includes(project.title.toLowerCase());
      const quotesContribution = !project.contribution || question.includes(project.contribution.toLowerCase());
      if (!namesProject || !quotesContribution) {
        data = getPracticeQuestion(session.category, session.job_description, previousQuestions.map((item: { text: string }) => item.text), session.mode);
        model = PRACTICE_MODEL;
      }
    }

    if (!data) return NextResponse.json({ error: "You’ve completed the available practice questions. End the session to review your answers." }, { status: 409 });

    const newQ = {
      index: nextIndex,
      text: data.questionText,
      type: data.questionType || "technical",
      difficultyLevel: data.difficultyLevel ?? session.difficulty_level,
      focusArea: data.focusArea || session.target_role,
      keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
      codingPrompt: "codingPrompt" in data ? data.codingPrompt || null : null,
      modelUsed: model,
    };

    await queryDb(
      `UPDATE public.interview_sessions
       SET questions = COALESCE(questions, '[]'::jsonb) || $1::jsonb,
           current_question_index = $2,
           updated_at = NOW()
       WHERE id = $3::uuid`,
      [JSON.stringify([newQ]), nextIndex, sessionId]
    );

    await queryDb(
      `INSERT INTO public.interview_transcripts (session_id, user_id, speaker, content, timestamp_ms)
       VALUES ($1::uuid, $2::uuid, 'ai_interviewer', $3, $4)`,
      [sessionId, auth.userId, data.questionText, Date.now()]
    );

    return NextResponse.json({ success: true, question: newQ, model });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Interview Question Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to generate interview question" }, { status: 500 });
  }
}
