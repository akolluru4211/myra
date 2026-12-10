import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { rateLimit } from "@/lib/rate-limiter";
import { isValidUuid, requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";
import { runInSandbox } from "@/lib/interview/code-sandbox";

export const dynamic = "force-dynamic";

const ALLOWED_LANGUAGES = new Set(["python", "java", "c", "cpp", "javascript", "typescript", "sql"]);

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`code-run:${auth.userId}`, { limit: 20, windowMs: 60_000 });
    if (!rl.allowed) return NextResponse.json({ success: false, error: "Rate limit exceeded" }, { status: 429 });

    const body = await req.json().catch(() => ({}));
    const sessionId = body.sessionId;
    if (!isValidUuid(sessionId)) {
      return NextResponse.json({ success: false, error: "Invalid sessionId" }, { status: 400 });
    }

    const language = String(body.language || "python").toLowerCase();
    if (!ALLOWED_LANGUAGES.has(language)) {
      return NextResponse.json({ success: false, error: "Unsupported language" }, { status: 400 });
    }

    const sourceCode = String(body.sourceCode || "");
    if (!sourceCode.trim() || sourceCode.length > 50000) {
      return NextResponse.json({ success: false, error: "Valid sourceCode is required (max 50KB)" }, { status: 400 });
    }

    const { rows: sessRows } = await queryDb<{ id: string }>(
      `SELECT id FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    if (!sessRows[0]) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    const result = await runInSandbox({ language, sourceCode, stdin: sanitizeText(body.stdin || "", 4000) });
    if (!result) {
      return NextResponse.json(
        {
          success: false,
          error: "SANDBOX_UNAVAILABLE",
          message: "Sandboxed code execution requires PISTON_API_URL or JUDGE0_API_URL to be configured. Untrusted code is never executed on the application server.",
        },
        { status: 503 }
      );
    }

    const { rows } = await queryDb(
      `INSERT INTO public.coding_submissions
       (session_id, user_id, language, problem_title, source_code, stdout, stderr, status, execution_time_ms)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        sessionId,
        auth.userId,
        language,
        sanitizeText(body.problemTitle || "Coding Exercise", 150),
        sourceCode,
        result.stdout,
        result.stderr,
        result.exitCode === 0 ? "ran" : "error",
        result.executionTimeMs,
      ]
    );

    return NextResponse.json({ success: true, result, submission: rows[0] });
  } catch (err) {
    console.error("[Interview Code Run Error]:", err);
    return NextResponse.json({ success: false, error: "Code execution failed" }, { status: 500 });
  }
}
