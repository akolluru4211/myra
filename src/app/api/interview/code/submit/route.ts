import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PROMPT_VERSIONS, runStudioAIJson } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, sanitizeText, wrapUntrustedInput } from "@/lib/studio/studio-auth";
import { runInSandbox } from "@/lib/interview/code-sandbox";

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

    const language = String(body.language || "python").toLowerCase();
    const sourceCode = String(body.sourceCode || "");
    const problemTitle = sanitizeText(body.problemTitle || "Coding Challenge", 150);
    const testCases: { input: string; expectedOutput: string }[] = Array.isArray(body.testCases)
      ? body.testCases.slice(0, 10)
      : [];

    const { rows: sessRows } = await queryDb<{ id: string }>(
      `SELECT id FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    if (!sessRows[0]) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    let passed = 0;
    const caseResults: { input: string; expected: string; actual: string; passed: boolean; stderr: string }[] = [];

    if (testCases.length > 0) {
      for (const tc of testCases) {
        const res = await runInSandbox({ language, sourceCode, stdin: String(tc.input || "") });
        if (!res) {
          return NextResponse.json(
            {
              success: false,
              error: "SANDBOX_UNAVAILABLE",
              message: "Sandboxed code execution requires PISTON_API_URL or JUDGE0_API_URL.",
            },
            { status: 503 }
          );
        }
        const actual = res.stdout.trim();
        const expected = String(tc.expectedOutput || "").trim();
        const ok = res.exitCode === 0 && actual === expected;
        if (ok) passed++;
        caseResults.push({ input: tc.input, expected, actual, passed: ok, stderr: res.stderr });
      }
    }

    let aiReview: Record<string, unknown> = {};
    try {
      const { data } = await runStudioAIJson<Record<string, unknown>>({
        userId: auth.userId,
        module: "interview",
        operation: "code_review",
        promptVersion: PROMPT_VERSIONS.INTERVIEW_EVALUATE,
        systemPrompt: `Review student's submitted code for correctness, time/space complexity, and edge cases. Return JSON: { "timeComplexity": "string", "spaceComplexity": "string", "strengths": ["string"], "improvements": ["string"] }`,
        prompt: `Problem: ${problemTitle}\nLanguage: ${language}\nPassed ${passed}/${testCases.length} tests\n${wrapUntrustedInput("source_code", sourceCode, 8000)}`,
        temperature: 0.2,
        maxTokens: 700,
      });
      aiReview = data;
    } catch {
      aiReview = { note: "AI code review skipped (AI provider unavailable)." };
    }

    const { rows } = await queryDb(
      `INSERT INTO public.coding_submissions
       (session_id, user_id, language, problem_title, source_code, status, passed_tests, total_tests, ai_review)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'submitted', $6, $7, $8::jsonb)
       RETURNING *`,
      [sessionId, auth.userId, language, problemTitle, sourceCode, passed, testCases.length, JSON.stringify(aiReview)]
    );

    return NextResponse.json({
      success: true,
      submission: rows[0],
      passedTests: passed,
      totalTests: testCases.length,
      caseResults,
      aiReview,
    });
  } catch (err) {
    console.error("[Interview Code Submit Error]:", err);
    return NextResponse.json({ success: false, error: "Code submission failed" }, { status: 500 });
  }
}
