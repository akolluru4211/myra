import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PROMPT_VERSIONS, runStudioAIJson } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, wrapUntrustedInput } from "@/lib/studio/studio-auth";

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

    const { rows: sessRows } = await queryDb(
      `SELECT * FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    const session = sessRows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    const [ansRes, codeRes] = await Promise.all([
      queryDb<{ question_text: string; answer_text: string; score: number | null; ai_feedback: Record<string, unknown> }>(
        `SELECT question_text, answer_text, score, ai_feedback FROM public.interview_answers
         WHERE session_id = $1::uuid ORDER BY question_index ASC`,
        [sessionId]
      ),
      queryDb<{ passed_tests: number; total_tests: number; problem_title: string }>(
        `SELECT passed_tests, total_tests, problem_title FROM public.coding_submissions
         WHERE session_id = $1::uuid AND status = 'submitted'`,
        [sessionId]
      ),
    ]);

    const answers = ansRes.rows;
    const codeSubs = codeRes.rows.filter(c => c.total_tests > 0);

    const scoredAnswers = answers.filter((a) => a.score !== null);
    const avgAnswerScore = scoredAnswers.length
      ? Math.round(scoredAnswers.reduce((s, a) => s + Number(a.score), 0) / scoredAnswers.length)
      : 0;
    const codingAccuracy = codeSubs.length
      ? Math.round(
          (codeSubs.reduce((s, c) => s + (c.passed_tests / c.total_tests) * 100, 0)) /
            codeSubs.length
        )
      : null;

    const unscoredPractice = !scoredAnswers.length && codingAccuracy === null;
    let reportPayload = {
      overallScore: codingAccuracy !== null && scoredAnswers.length === 0 ? codingAccuracy : avgAnswerScore,
      rubricScores: {
        technicalKnowledge: avgAnswerScore,
        answerRelevance: avgAnswerScore,
        communicationClarity: avgAnswerScore,
        problemSolving: codingAccuracy ?? avgAnswerScore,
        answerStructure: avgAnswerScore,
        completeness: answers.length > 0 ? Math.min(100, answers.length * 25) : 0,
        codingAccuracy,
      },
      strongAnswers: answers.filter((a) => Number(a.score ?? 0) >= 75).map((a) => a.question_text),
      missedConcepts: answers
        .flatMap((a) => (Array.isArray((a.ai_feedback as { improvements?: string[] })?.improvements) ? (a.ai_feedback as { improvements: string[] }).improvements : []))
        .slice(0, 6),
      suggestedAnswers: [] as { question: string; suggestion: string }[],
      areasOfImprovement: answers
        .flatMap((a) => (Array.isArray((a.ai_feedback as { improvements?: string[] })?.improvements) ? (a.ai_feedback as { improvements: string[] }).improvements : []))
        .slice(0, 5),
      recommendedResources: [] as { title: string; topic: string }[],
      summary:
        unscoredPractice ? `Practice only — ${answers.length} answers saved without AI scoring.` :
        answers.length === 0 && codeSubs.length === 0
          ? "Session ended before any answers or code submissions were recorded."
          : `Completed ${answers.length} Q&A responses and ${codeSubs.length} code submissions.`,
    };

    const checklist = answers.filter(answer => answer.ai_feedback?.model === "project-checklist");
    if (checklist.length) {
      reportPayload.summary = [
        "Includes local checklist coverage for " + checklist.length + (checklist.length === 1 ? " answer." : " answers.") + " Each check counts for 25%.",
        checklist[0].ai_feedback.briefReaction,
        ...reportPayload.areasOfImprovement,
      ].join(" ");
      // The checklist measures coverage only. It cannot infer technical proficiency.
      reportPayload.strongAnswers = [];
      reportPayload.rubricScores = Object.create(null);
    } else if (answers.length > 0 && !unscoredPractice) {
      try {
        const { data } = await runStudioAIJson<typeof reportPayload>({
          userId: auth.userId,
          module: "interview",
          operation: "complete_report",
          promptVersion: PROMPT_VERSIONS.INTERVIEW_EVALUATE,
          systemPrompt: `Synthesize an evidence-based interview practice report grounded ONLY in the recorded Q&A and scores. Do NOT invent scores or facts. Return JSON matching:
{
  "overallScore": number,
  "rubricScores": { "technicalKnowledge": number, "answerRelevance": number, "communicationClarity": number, "problemSolving": number, "answerStructure": number, "completeness": number, "codingAccuracy": number|null },
  "strongAnswers": ["string"],
  "missedConcepts": ["string"],
  "suggestedAnswers": [{ "question": "string", "suggestion": "string" }],
  "areasOfImprovement": ["string"],
  "recommendedResources": [{ "title": "string", "topic": "string" }],
  "summary": "string"
}`,
          prompt: `Role: ${session.target_role} | Category: ${session.category}\nBaseline avg score: ${avgAnswerScore}\n${wrapUntrustedInput("recorded_qa", JSON.stringify(answers), 9000)}`,
          temperature: 0.25,
          maxTokens: 1600,
        });
        reportPayload = { ...reportPayload, ...data, overallScore: reportPayload.overallScore };
      } catch {
        // Keep deterministic factual breakdown from recorded answers
      }
    }

    const { rows: repRows } = await queryDb(
      `INSERT INTO public.interview_reports
       (session_id, user_id, overall_score, rubric_scores, strong_answers, missed_concepts, suggested_answers, areas_of_improvement, recommended_resources, summary)
       VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10)
       ON CONFLICT (session_id) DO UPDATE SET
         overall_score = EXCLUDED.overall_score,
         rubric_scores = EXCLUDED.rubric_scores,
         strong_answers = EXCLUDED.strong_answers,
         missed_concepts = EXCLUDED.missed_concepts,
         suggested_answers = EXCLUDED.suggested_answers,
         areas_of_improvement = EXCLUDED.areas_of_improvement,
         recommended_resources = EXCLUDED.recommended_resources,
         summary = EXCLUDED.summary
       RETURNING *`,
      [
        sessionId,
        auth.userId,
        reportPayload.overallScore,
        JSON.stringify(reportPayload.rubricScores),
        JSON.stringify(reportPayload.strongAnswers),
        JSON.stringify(reportPayload.missedConcepts),
        JSON.stringify(reportPayload.suggestedAnswers),
        JSON.stringify(reportPayload.areasOfImprovement),
        JSON.stringify(reportPayload.recommendedResources),
        reportPayload.summary,
      ]
    );

    await queryDb(
      `UPDATE public.interview_sessions
       SET status = 'completed', overall_score = $1, completed_at = NOW(), updated_at = NOW(),
           metrics = COALESCE(metrics, '{}'::jsonb) || jsonb_build_object('practice_unscored', $3::boolean)
       WHERE id = $2::uuid`,
      [reportPayload.overallScore, sessionId, unscoredPractice]
    );

    return NextResponse.json({ success: true, report: repRows[0] });
  } catch (err) {
    console.error("[Interview Complete Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to complete interview" }, { status: 500 });
  }
}
