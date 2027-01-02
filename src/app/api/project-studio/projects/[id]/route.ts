import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth, sanitizeHttpsUrl, sanitizeStringArray, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows } = await queryDb(`SELECT * FROM public.project_documents WHERE id = $1::uuid LIMIT 1`, [params.id]);
    const project = rows[0];
    if (!project) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    if (project.user_id !== auth.userId && !project.is_published) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const [evalRes, evRes, skillRes] = await Promise.all([
      queryDb(`SELECT * FROM public.project_evaluations WHERE project_document_id = $1::uuid ORDER BY created_at DESC LIMIT 5`, [params.id]),
      queryDb(`SELECT * FROM public.project_evidence WHERE project_document_id = $1::uuid ORDER BY created_at DESC`, [params.id]),
      queryDb(`SELECT * FROM public.project_skill_mappings WHERE project_document_id = $1::uuid ORDER BY created_at DESC`, [params.id]),
    ]);

    return NextResponse.json({
      success: true,
      project,
      isOwner: project.user_id === auth.userId,
      evaluations: evalRes.rows,
      evidence: evRes.rows,
      skillMappings: skillRes.rows,
    });
  } catch (err) {
    console.error("[Project Studio Get Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load project" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: existingRows } = await queryDb<{ user_id: string; project_type: string }>(
      `SELECT user_id, project_type FROM public.project_documents WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    if (!existingRows[0]) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    if (existingRows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const sets: string[] = [];
    const vals: unknown[] = [];

    const addText = (col: string, val: unknown, max = 4000) => {
      if (typeof val === "string") {
        vals.push(sanitizeText(val, max));
        sets.push(`${col} = $${vals.length}`);
      }
    };
    addText("title", body.title, 160);
    if (!["Year 3 Capstone", "Year 4 Capstone"].includes(existingRows[0].project_type)) addText("project_type", body.projectType, 60);
    addText("problem_statement", body.problemStatement, 4000);
    addText("objectives", body.objectives, 3000);
    addText("proposed_solution", body.proposedSolution, 4000);
    addText("architecture_notes", body.architectureNotes, 4000);
    addText("implementation_details", body.implementationDetails, 5000);
    addText("challenges", body.challenges, 3000);
    addText("results", body.results, 3000);
    addText("future_improvements", body.futureImprovements, 3000);
    addText("individual_contribution", body.individualContribution, 2000);
    addText("readme_markdown", body.readmeMarkdown, 15000);

    if (Array.isArray(body.techStack)) {
      vals.push(JSON.stringify(sanitizeStringArray(body.techStack, 25)));
      sets.push(`tech_stack = $${vals.length}::jsonb`);
    }
    if (Array.isArray(body.features)) {
      vals.push(JSON.stringify(sanitizeStringArray(body.features, 25)));
      sets.push(`features = $${vals.length}::jsonb`);
    }
    if (Array.isArray(body.diagrams)) {
      vals.push(JSON.stringify(body.diagrams.slice(0, 12)));
      sets.push(`diagrams = $${vals.length}::jsonb`);
    }
    if (body.githubUrl !== undefined) {
      vals.push(sanitizeHttpsUrl(body.githubUrl));
      sets.push(`github_url = $${vals.length}`);
    }
    if (body.demoUrl !== undefined) {
      vals.push(sanitizeHttpsUrl(body.demoUrl));
      sets.push(`demo_url = $${vals.length}`);
    }

    if (sets.length === 0) return NextResponse.json({ success: false, error: "No valid fields to update" }, { status: 400 });

    vals.push(params.id);
    const { rows } = await queryDb(
      `UPDATE public.project_documents SET ${sets.join(", ")}, updated_at = NOW() WHERE id = $${vals.length}::uuid RETURNING *`,
      vals
    );

    return NextResponse.json({ success: true, project: rows[0] });
  } catch (err) {
    console.error("[Project Studio Patch Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update project" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows } = await queryDb<{ id: string }>(
      `DELETE FROM public.project_documents WHERE id = $1::uuid AND user_id = $2::uuid RETURNING id`,
      [params.id, auth.userId]
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Project not found or forbidden" }, { status: 404 });

    return NextResponse.json({ success: true, deletedId: rows[0].id });
  } catch (err) {
    console.error("[Project Studio Delete Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to delete project" }, { status: 500 });
  }
}
