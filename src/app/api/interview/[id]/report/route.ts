import { NextRequest, NextResponse } from "next/server";
import { readProjectPracticeContext } from "@/lib/interview/practice-fallback";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid session ID" }, { status: 400 });

    const { rows: sessRows } = await queryDb<{ user_id: string; job_description: string | null }>(
      `SELECT user_id, job_description FROM public.interview_sessions WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    if (!sessRows[0]) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });
    if (sessRows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const [repRes, ansRes, roadRes] = await Promise.all([
      queryDb(`SELECT * FROM public.interview_reports WHERE session_id = $1::uuid LIMIT 1`, [params.id]),
      queryDb(`SELECT * FROM public.interview_answers WHERE session_id = $1::uuid ORDER BY question_index ASC`, [params.id]),
      queryDb(`SELECT * FROM public.improvement_roadmaps WHERE session_id = $1::uuid ORDER BY created_at DESC LIMIT 1`, [params.id]),
    ]);

    return NextResponse.json({
      success: true,
      report: repRes.rows[0] || null,
      project: readProjectPracticeContext(sessRows[0].job_description || ""),
      answers: ansRes.rows,
      roadmap: roadRes.rows[0] || null,
    });
  } catch (err) {
    console.error("[Interview Report Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load report" }, { status: 500 });
  }
}
