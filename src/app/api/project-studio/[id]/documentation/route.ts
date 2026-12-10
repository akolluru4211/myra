import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { PROMPT_VERSIONS, runStudioAIJson, StudioAIUnavailableError } from "@/lib/ai/studio-ai";
import { isValidUuid, requireStudioAuth, sanitizeText, wrapUntrustedInput } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

function isValidMermaidSyntax(code: string): boolean {
  const trimmed = (code || "").trim();
  return /^(flowchart|graph|sequenceDiagram|erDiagram|classDiagram|stateDiagram|stateDiagram-v2)\b/m.test(trimmed);
}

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

    const body = await req.json().catch(() => ({}));
    const mode = sanitizeText(body.mode || "documentation", 40); // 'documentation' | 'readme' | 'architecture'

    const { data, model } = await runStudioAIJson<{
      abstract?: string;
      methodology?: string;
      readmeMarkdown?: string;
      architectureExplanation?: string;
      mermaidDiagrams?: { type: string; title: string; mermaidCode: string }[];
      resumeSummary?: string;
    }>({
      userId: auth.userId,
      module: "project_studio",
      operation: mode,
      promptVersion: PROMPT_VERSIONS.PROJECT_DOCS,
      systemPrompt: `Generate grounded project documentation strictly from the provided project record.
NEVER invent completed features, benchmarks, or research findings. Clearly label proposed vs implemented parts.
If generating Mermaid diagrams, use valid syntax starting with flowchart, sequenceDiagram, erDiagram, or classDiagram.
Return strict JSON:
{
  "abstract": "string",
  "methodology": "string",
  "readmeMarkdown": "string",
  "architectureExplanation": "string",
  "mermaidDiagrams": [{ "type": "System Architecture|ERD|Data Flow|API Workflow", "title": "string", "mermaidCode": "string" }],
  "resumeSummary": "string"
}`,
      prompt: `Mode: ${mode}\n${wrapUntrustedInput("project_record", JSON.stringify(project), 9000)}`,
      temperature: 0.3,
      maxTokens: 2000,
    });

    const validDiagrams = (data.mermaidDiagrams || []).filter((d) => isValidMermaidSyntax(d.mermaidCode));

    return NextResponse.json({
      success: true,
      generated: { ...data, mermaidDiagrams: validDiagrams },
      model,
      requiresApproval: true,
    });
  } catch (err) {
    if (err instanceof StudioAIUnavailableError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
    console.error("[Project Studio Docs Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to generate documentation" }, { status: 500 });
  }
}
