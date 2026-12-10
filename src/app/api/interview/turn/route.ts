import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";
import { logger } from "@/lib/logger";

const INTERVIEWER_VERSION = "edworld-interviewer-v1";

export const dynamic = "force-dynamic";

import { requireStudioAuth } from "@/lib/studio/studio-auth";

export async function POST(req: NextRequest) {
  const auth = await requireStudioAuth(req);
  if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const requestId = req.headers.get("x-request-id") || `req-${Date.now()}`;
  const log = logger.child({ request_id: requestId, route: "/api/interview/turn", service: "interview" });
  const startTime = Date.now();

  // Rate limit: 10 turns per minute per IP (AI endpoint — expensive to abuse)
  const ip = getClientIp(req);
  const rl = rateLimit(`interview-turn:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    log.warn("Rate limit exceeded", { ip, limit: rl.limit });
    return NextResponse.json(
      { success: false, error: "Too many requests. Please wait before continuing." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((rl.reset - Date.now()) / 1000)),
          "x-request-id": requestId,
        },
      }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const {
      questionText = "",
      candidateTranscript = "",
      isFollowUp = false,
      questionIndex = 0,
      totalQuestions = 3,
      targetRole = "Software Engineer",
      category = "Software Engineering",
      resumeContext = "",
      candidateName = "",
      userId = "anonymous",
      sessionId = "",
    } = body;

    if (!questionText) {
      return NextResponse.json(
        { error: "questionText is required." },
        { status: 400 }
      );
    }

    // Deterministic interview turn evaluation
    const words = (candidateTranscript || "").trim().split(/\s+/).filter(Boolean);
    const shouldFollowUp = !isFollowUp && words.length > 0 && words.length < 18 && Number(questionIndex) < Number(totalQuestions);
    const turnResult = shouldFollowUp
      ? {
          action: "follow_up",
          spokenText: `Thanks${candidateName ? `, ${candidateName}` : ""}. Could you elaborate a bit more on the specific technical trade-offs or measurable outcome in your approach?`,
          followUpQuestion: "Could you share a concrete metric or edge case you handled?",
          referencedPhrase: words.slice(0, 6).join(" "),
          reasoning: "Short initial response; prompting for concrete detail.",
          modelVersion: INTERVIEWER_VERSION,
        }
      : {
          action: "next",
          spokenText: "Thank you for walking through that. Let's move on to the next question.",
          followUpQuestion: null,
          referencedPhrase: null,
          reasoning: "Proceeding to next interview question.",
          modelVersion: INTERVIEWER_VERSION,
        };

    const latencyMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      action: turnResult.action,
      spokenText: turnResult.spokenText,
      followUpQuestion: turnResult.followUpQuestion || null,
      referencedPhrase: turnResult.referencedPhrase || null,
      reasoning: turnResult.reasoning,
      modelVersion: turnResult.modelVersion,
      latencyMs,
    });
  } catch (err: any) {
    console.error("[Interview Turn Error]:", err);
    // Graceful fallback turn so candidate interview never freezes or dead-ends
    return NextResponse.json({
      success: true,
      action: "next",
      spokenText: "Understood. Let's move to our next question.",
      reasoning: "Graceful recovery on internal processing exception.",
      modelVersion: INTERVIEWER_VERSION,
      latencyMs: Date.now() - startTime,
    });
  }
}
