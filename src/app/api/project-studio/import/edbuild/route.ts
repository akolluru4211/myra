import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { getProjectRole } from "@/lib/collab/collab-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const edbuildProjectId = body.edbuildProjectId;
    if (!isValidUuid(edbuildProjectId)) {
      return NextResponse.json({ success: false, error: "Invalid edbuildProjectId" }, { status: 400 });
    }

    const role = await getProjectRole(edbuildProjectId, auth.userId);
    if (!role) {
      return NextResponse.json({ success: false, error: "Forbidden: You are not a member of this EdBuild project" }, { status: 403 });
    }

    const { rows: existing } = await queryDb(
      `SELECT * FROM public.project_documents WHERE edbuild_project_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [edbuildProjectId, auth.userId]
    );
    if (existing[0]) {
      return NextResponse.json({ success: true, project: existing[0], reusedExisting: true });
    }

    const { rows: ebRows } = await queryDb(
      `SELECT * FROM public.edbuild_projects WHERE id = $1::uuid LIMIT 1`,
      [edbuildProjectId]
    );
    const eb = ebRows[0];
    if (!eb) return NextResponse.json({ success: false, error: "EdBuild project not found" }, { status: 404 });

    const { rows: memRows } = await queryDb<{ full_name: string; role: string; contribution_summary: string | null }>(
      `SELECT COALESCE(p.name, u.email) AS full_name, pm.role, pm.contribution_summary
       FROM public.project_members pm
       JOIN public.users u ON u.id = pm.user_id
       LEFT JOIN public.profiles p ON p.id = pm.user_id
       WHERE pm.project_id = $1::uuid`,
      [edbuildProjectId]
    );

    const { rows: inserted } = await queryDb(
      `INSERT INTO public.project_documents
       (user_id, edbuild_project_id, title, project_type, problem_statement, proposed_solution, tech_stack, github_url, demo_url, team_members, individual_contribution)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb, $11)
       RETURNING *`,
      [
        auth.userId,
        edbuildProjectId,
        eb.name,
        eb.category || "Software",
        eb.problem_statement || eb.short_description || "",
        eb.proposed_solution || "",
        JSON.stringify(eb.tech_stack || []),
        eb.github_url || null,
        eb.demo_url || null,
        JSON.stringify(memRows),
        `Imported from EdBuild (${role}).`,
      ]
    );

    return NextResponse.json({ success: true, project: inserted[0] }, { status: 201 });
  } catch (err) {
    console.error("[Project Studio EdBuild Import Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to import EdBuild project" }, { status: 500 });
  }
}
