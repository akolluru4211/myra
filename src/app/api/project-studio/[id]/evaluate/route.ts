import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows } = await queryDb(`SELECT * FROM public.project_documents WHERE id = $1::uuid AND user_id = $2::uuid LIMIT 1`, [
      params.id,
      auth.userId,
    ]);
    const project = rows[0];
    if (!project) return NextResponse.json({ success: false, error: "Project not found or forbidden" }, { status: 404 });

    const { rows: evidenceRows } = await queryDb(
      `SELECT evidence_type, title, summary, verification_level FROM public.project_evidence WHERE project_document_id = $1::uuid`,
      [params.id]
    );

    const { data, model } = await runStudioAIJson<{
      overallScore: number;
      dimensions: Record<string, number>;
      suggestions: string[];
      demonstratedSkills: string[];
    }>({
      userId: auth.userId,
      module: "project_studio",
      operation: "evaluate",
      promptVersion: PROMPT_VERSIONS.PROJECT_EVALUATE,
      systemPrompt: `Evaluate project documentation and evidence objectively. Never invent test results or deployments not present in the record.
Return strict JSON:
{
  "overallScore": 0-100,
  "dimensions": {
    "problemDefinition": 0-100,
    "technicalComplexity": 0-100,
    "documentationQuality": 0-100,
    "testingEvidence": 0-100,
    "securityConsiderations": 0-100,
    "deploymentReadiness": 0-100
  },
  "suggestions": ["string"],
  "demonstratedSkills": ["string"]
}`,
      prompt: `${wrapUntrustedInput("project", JSON.stringify(project), 8000)}\n${wrapUntrustedInput("evidence", JSON.stringify(evidenceRows), 3000)}`,
      temperature: 0.25,
      maxTokens: 1200,
    });

    const overall = Math.min(100, Math.max(0, Math.round(Number(data.overallScore) || 0)));
    const { rows: saved } = await queryDb(
      `INSERT INTO public.project_evaluations (project_document_id, user_id, overall_score, dimensions, suggestions, demonstrated_skills)
       VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, $5::jsonb, $6::jsonb)
       RETURNING *`,
      [
        params.id,
        auth.userId,
        overall,
        JSON.stringify(data.dimensions || {}),
        JSON.stringify(data.suggestions || []),
        JSON.stringify(data.demonstratedSkills || []),
      ]
    );

    return NextResponse.json({ success: true, evaluation: saved[0], model }, { status: 201 });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Project Studio Evaluate Error]:", err);
    return NextResponse.json({ success: false, error: "Evaluation failed" }, { status: 500 });
  }
}
