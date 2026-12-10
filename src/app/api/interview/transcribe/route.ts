import { NextRequest, NextResponse } from "next/server";
import { requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    if (!openaiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "STT_UNAVAILABLE",
          message: "Server speech-to-text requires OPENAI_API_KEY. Use live browser speech recognition or text mode.",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData().catch(() => null);
    const audio = formData?.get("audio");
    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ success: false, error: "Audio file is required" }, { status: 400 });
    }
    if (audio.size > 15 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: "Audio exceeds 15MB limit" }, { status: 400 });
    }

    const upstreamForm = new FormData();
    upstreamForm.append("file", audio, "speech.webm");
    upstreamForm.append("model", "whisper-1");

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: upstreamForm,
      signal: AbortSignal.timeout(25000),
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: "Transcription provider failed" }, { status: 502 });
    }

    const json = await res.json();
    return NextResponse.json({ success: true, text: json.text || "" });
  } catch (err) {
    console.error("[Interview Transcribe Error]:", err);
    return NextResponse.json({ success: false, error: "Transcription failed" }, { status: 500 });
  }
}
