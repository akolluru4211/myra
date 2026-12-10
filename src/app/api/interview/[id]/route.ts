import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    if (!isValidUuid(params.id)) {
      return NextResponse.json({ success: false, error: "Invalid session ID" }, { status: 400 });
    }

    const { rows: sessRows } = await queryDb(
      `SELECT * FROM public.interview_sessions WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    const session = sessRows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });
    if (session.user_id !== auth.userId) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [answersRes, transcriptsRes, codingRes, reportRes] = await Promise.all([
      queryDb(`SELECT * FROM public.interview_answers WHERE session_id = $1::uuid ORDER BY question_index ASC`, [params.id]),
      queryDb(`SELECT * FROM public.interview_transcripts WHERE session_id = $1::uuid ORDER BY created_at ASC`, [params.id]),
      queryDb(`SELECT * FROM public.coding_submissions WHERE session_id = $1::uuid ORDER BY created_at DESC`, [params.id]),
      queryDb(`SELECT * FROM public.interview_reports WHERE session_id = $1::uuid LIMIT 1`, [params.id]),
    ]);

    return NextResponse.json({
      success: true,
      session,
      answers: answersRes.rows,
      transcripts: transcriptsRes.rows,
      codingSubmissions: codingRes.rows,
      report: reportRes.rows[0] || null,
    });
  } catch (err) {
    console.error("[Interview Get Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load interview session" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    if (!isValidUuid(params.id)) {
      return NextResponse.json({ success: false, error: "Invalid session ID" }, { status: 400 });
    }

    const { rows } = await queryDb<{ id: string }>(
      `DELETE FROM public.interview_sessions WHERE id = $1::uuid AND user_id = $2::uuid RETURNING id`,
      [params.id, auth.userId]
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Session not found or forbidden" }, { status: 404 });

    return NextResponse.json({ success: true, deletedId: rows[0].id });
  } catch (err) {
    console.error("[Interview Delete Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to delete session" }, { status: 500 });
  }
}
