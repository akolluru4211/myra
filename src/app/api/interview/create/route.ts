import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set(["text", "voice", "video", "coding"]);
const ALLOWED_DURATIONS = new Set([5, 10, 15, 30, 45, 60]);
const ALLOWED_PERSONAS = new Set([
  "HR Recruiter",
  "Technical Lead",
  "Engineering Manager",
  "Senior Developer",
  "Startup Founder",
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const category = sanitizeText(body.category || "Technical Interview", 80);
    const targetRole = sanitizeText(body.targetRole || "Software Engineer", 80);
    const experienceLevel = sanitizeText(body.experienceLevel || "Fresher / Entry", 60);
    const difficultyLevel = Math.min(2, Math.max(0, Number(body.difficultyLevel ?? 1)));
    const durationMinutes = ALLOWED_DURATIONS.has(Number(body.durationMinutes))
      ? Number(body.durationMinutes)
      : 15;
    const preferredLanguage = sanitizeText(body.preferredLanguage || "English", 40);
    const mode = ALLOWED_MODES.has(body.mode) ? body.mode : "text";
    const targetCompany = sanitizeText(body.targetCompany || "", 80);
    const persona = ALLOWED_PERSONAS.has(body.persona) ? body.persona : "Technical Lead";
    const jobDescription = sanitizeText(body.jobDescription || "", 8000);
    const resumeId = isValidUuid(body.resumeId) ? body.resumeId : null;
    const voiceVideoConsent = Boolean(body.voiceVideoConsent);

    if ((mode === "voice" || mode === "video") && !voiceVideoConsent) {
      return NextResponse.json(
        {
          success: false,
          error: "CONSENT_REQUIRED",
          message: "Explicit audio/video processing consent is required before creating a voice or video interview.",
        },
        { status: 400 }
      );
    }

    if (resumeId) {
      const { rows: rRows } = await queryDb<{ id: string }>(
        `SELECT id FROM public.resumes WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
        [resumeId, auth.userId]
      );
      if (!rRows[0]) {
        return NextResponse.json({ success: false, error: "Selected resume not found" }, { status: 404 });
      }
    }

    if (voiceVideoConsent) {
      await queryDb(
        `INSERT INTO public.user_consents (user_id, consent_type, granted, retention_days, consent_text)
         VALUES ($1::uuid, 'interview_audio_video', true, 30, $2)`,
        [
          auth.userId,
          "User consented to microphone/camera preview and speech transcription for AI practice simulation (30-day retention). No facial or emotion scoring is performed.",
        ]
      );
    }

    const { rows } = await queryDb(
      `INSERT INTO public.interview_sessions
       (user_id, category, difficulty_level, target_role, experience_level, mode, duration_minutes, preferred_language, target_company, persona, resume_id, job_description, voice_opt_in, status, overall_score, questions, metrics)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'created', 0, '[]'::jsonb, '{}'::jsonb)
       RETURNING *`,
      [
        auth.userId,
        category,
        difficultyLevel,
        targetRole,
        experienceLevel,
        mode,
        durationMinutes,
        preferredLanguage,
        targetCompany,
        persona,
        resumeId,
        jobDescription,
        voiceVideoConsent,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        session: rows[0],
        simulationNotice: `AI simulation persona: ${persona}. Not a real recruiter or hiring decision.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Interview Create Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create interview session" }, { status: 500 });
  }
}
