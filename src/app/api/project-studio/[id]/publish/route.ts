import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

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
    const p = rows[0];
    if (!p) return NextResponse.json({ success: false, error: "Project not found or forbidden" }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const target = String(body.target || "portfolio"); // 'publish' | 'portfolio' | 'resume'

    if (target === "resume" && isValidUuid(body.resumeId)) {
      const { rows: rRows } = await queryDb<{ user_id: string; content: Record<string, unknown> }>(
        `SELECT user_id, content FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
        [body.resumeId]
      );
      if (!rRows[0]) return NextResponse.json({ success: false, error: "Target resume not found" }, { status: 404 });
      if (rRows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

      const content = { ...(rRows[0].content || {}) };
      const projects = Array.isArray(content.projects) ? [...content.projects] : [];
      projects.push({
        name: p.title,
        techStack: Array.isArray(p.tech_stack) ? p.tech_stack : [],
        description: p.proposed_solution || p.problem_statement || "",
        bullets: p.results ? [p.results] : [],
        url: p.github_url || p.demo_url || "",
      });
      content.projects = projects;

      await queryDb(`UPDATE public.resumes SET content = $1::jsonb, updated_at = NOW() WHERE id = $2::uuid`, [
        JSON.stringify(content),
        body.resumeId,
      ]);
      return NextResponse.json({ success: true, syncedToResumeId: body.resumeId });
    }

    const nextPublished = body.isPublished !== undefined ? Boolean(body.isPublished) : true;
    await queryDb(
      `UPDATE public.project_documents SET is_published = $1, published_at = CASE WHEN $1 THEN NOW() ELSE NULL END, updated_at = NOW() WHERE id = $2::uuid`,
      [nextPublished, params.id]
    );

    if (nextPublished) {
      const { rows: skillRows } = await queryDb<{ skill_name: string }>(
        `SELECT skill_name FROM public.project_skill_mappings WHERE project_document_id = $1::uuid`,
        [params.id]
      );
      const verifiedSkills = skillRows.map((s) => s.skill_name);

      await queryDb(
        `INSERT INTO public.portfolio_entries (user_id, project_document_id, edbuild_project_id, title, summary, tech_stack, verified_skills, github_url, demo_url, is_public)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, true)`,
        [
          auth.userId,
          params.id,
          p.edbuild_project_id || null,
          p.title,
          p.proposed_solution || p.problem_statement || "",
          JSON.stringify(p.tech_stack || []),
          JSON.stringify(verifiedSkills),
          p.github_url || null,
          p.demo_url || null,
        ]
      );
    }

    return NextResponse.json({ success: true, isPublished: nextPublished });
  } catch (err) {
    console.error("[Project Studio Publish Error]:", err);
    return NextResponse.json({ success: false, error: "Publish failed" }, { status: 500 });
  }
}
