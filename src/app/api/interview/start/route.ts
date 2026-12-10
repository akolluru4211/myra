import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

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

    const { rows } = await queryDb<{ id: string; status: string; persona: string; mode: string; voice_opt_in: boolean }>(
      `SELECT id, status, persona, mode, voice_opt_in FROM public.interview_sessions
       WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [sessionId, auth.userId]
    );
    const session = rows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });

    if ((session.mode === "voice" || session.mode === "video") && !session.voice_opt_in) {
      return NextResponse.json({ success: false, error: "Audio/video consent required" }, { status: 400 });
    }

    const { rows: updated } = await queryDb(
      `UPDATE public.interview_sessions
       SET status = 'in_progress', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING *`,
      [sessionId, auth.userId]
    );

    await queryDb(
      `INSERT INTO public.interview_transcripts (session_id, user_id, speaker, content, timestamp_ms)
       VALUES ($1::uuid, $2::uuid, 'system', $3, 0)`,
      [
        sessionId,
        auth.userId,
        `Session started with AI simulation persona (${session.persona}). Scores are practice assessments only.`,
      ]
    );

    return NextResponse.json({ success: true, session: updated[0] });
  } catch (err) {
    console.error("[Interview Start Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to start interview" }, { status: 500 });
  }
}
