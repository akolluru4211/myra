import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid session ID" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const horizonDays = [7, 15, 30].includes(Number(body.horizonDays)) ? Number(body.horizonDays) : 7;

    // Allow toggling task completion without AI call
    if (body.roadmapId && typeof body.toggleTaskIndex === "number") {
      const { rows: rmRows } = await queryDb<{ id: string; tasks: { completed?: boolean }[] }>(
        `SELECT id, tasks FROM public.improvement_roadmaps WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
        [body.roadmapId, auth.userId]
      );
      const rm = rmRows[0];
      if (!rm) return NextResponse.json({ success: false, error: "Roadmap not found" }, { status: 404 });
      const tasks = Array.isArray(rm.tasks) ? [...rm.tasks] : [];
      if (tasks[body.toggleTaskIndex]) {
        tasks[body.toggleTaskIndex] = { ...tasks[body.toggleTaskIndex], completed: !tasks[body.toggleTaskIndex].completed };
      }
      const done = tasks.filter((t) => t.completed).length;
      const pct = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
      const { rows: updated } = await queryDb(
        `UPDATE public.improvement_roadmaps SET tasks = $1::jsonb, progress_pct = $2, updated_at = NOW() WHERE id = $3::uuid RETURNING *`,
        [JSON.stringify(tasks), pct, rm.id]
      );
      return NextResponse.json({ success: true, roadmap: updated[0] });
    }

    const { rows: sessRows } = await queryDb<{ id: string; user_id: string; target_role: string; category: string }>(
      `SELECT id, user_id, target_role, category FROM public.interview_sessions WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    const session = sessRows[0];
    if (!session) return NextResponse.json({ success: false, error: "Session not found" }, { status: 404 });
    if (session.user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const { rows: repRows } = await queryDb(
      `SELECT overall_score, areas_of_improvement, missed_concepts FROM public.interview_reports WHERE session_id = $1::uuid LIMIT 1`,
      [params.id]
    );

    const { data, model } = await runStudioAIJson<{
      title: string;
      tasks: {
        day: number;
        topic: string;
        exercise: string;
        codingChallenge: string;
        resource: string;
      }[];
    }>({
      userId: auth.userId,
      module: "interview",
      operation: "generate_roadmap",
      promptVersion: PROMPT_VERSIONS.INTERVIEW_ROADMAP,
      systemPrompt: `Create a practical ${horizonDays}-day interview improvement roadmap for ${session.target_role}.
Return strict JSON:
{
  "title": "string",
  "tasks": [
    { "day": 1, "topic": "string", "exercise": "string", "codingChallenge": "string", "resource": "string" }
  ]
}`,
      prompt: `Role: ${session.target_role}\nCategory: ${session.category}\n${wrapUntrustedInput("report_gaps", JSON.stringify(repRows[0] || {}), 3000)}`,
      temperature: 0.4,
      maxTokens: 2000,
    });

    const normalizedTasks = (Array.isArray(data.tasks) ? data.tasks : []).map((t, idx) => ({
      day: Number(t.day || idx + 1),
      topic: String(t.topic || ""),
      exercise: String(t.exercise || ""),
      codingChallenge: String(t.codingChallenge || ""),
      resource: String(t.resource || ""),
      completed: false,
    }));

    const { rows: saved } = await queryDb(
      `INSERT INTO public.improvement_roadmaps (session_id, user_id, horizon_days, target_role, title, tasks, progress_pct)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::jsonb, 0)
       RETURNING *`,
      [
        params.id,
        auth.userId,
        horizonDays,
        session.target_role,
        data.title || `${horizonDays}-Day ${session.target_role} Plan`,
        JSON.stringify(normalizedTasks),
      ]
    );

    return NextResponse.json({ success: true, roadmap: saved[0], model }, { status: 201 });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Interview Roadmap Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to generate roadmap" }, { status: 500 });
  }
}
