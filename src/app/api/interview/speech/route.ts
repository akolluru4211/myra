import { NextRequest, NextResponse } from "next/server";
import { requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const text = sanitizeText(body.text || "", 2000);
    if (!text) return NextResponse.json({ success: false, error: "text is required" }, { status: 400 });

    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    if (!openaiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "TTS_UNAVAILABLE",
          message: "Server TTS requires OPENAI_API_KEY. Client browser speechSynthesis fallback can be used.",
        },
        { status: 503 }
      );
    }

    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({ model: "tts-1", voice: "alloy", input: text }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: "TTS provider failed" }, { status: 502 });
    }

    const audioBuffer = await res.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[Interview Speech Error]:", err);
    return NextResponse.json({ success: false, error: "Speech synthesis failed" }, { status: 500 });
  }
}
