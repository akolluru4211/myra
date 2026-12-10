import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  getProjectRole,
  isValidUuid,
  logCollabActivity,
  PROJECT_CATEGORIES,
  PROJECT_STAGES,
  requireCollabAuth,
  sanitizeHttpsUrl,
  sanitizeStringArray,
  sanitizeText,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) {
      return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });
    }

    const { rows: projRows } = await queryDb(
      `SELECT p.*, prof.name AS owner_name, prof.username AS owner_username, prof.avatar_url AS owner_avatar
       FROM public.edbuild_projects p
       LEFT JOIN public.profiles prof ON prof.id = p.owner_id
       WHERE p.id = $1::uuid LIMIT 1`,
      [projectId]
    );
    const project = projRows[0];
    if (!project) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const myRole = await getProjectRole(projectId, auth.userId);
    if (project.visibility === "private" && !myRole) {
      return NextResponse.json({ success: false, error: "Forbidden: Private project" }, { status: 403 });
    }

    const [membersRes, tasksRes, milestonesRes, feedbackRes, resourcesRes, activityRes, savedRes, appsRes] =
      await Promise.all([
        queryDb(
          `SELECT pm.*, prof.name, prof.username, prof.avatar_url, prof.headline
           FROM public.project_members pm
           LEFT JOIN public.profiles prof ON prof.id = pm.user_id
           WHERE pm.project_id = $1::uuid
           ORDER BY CASE pm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, pm.joined_at ASC`,
          [projectId]
        ),
        queryDb(
          `SELECT t.*, prof.name AS assignee_name
           FROM public.project_tasks t
           LEFT JOIN public.profiles prof ON prof.id = t.assignee_id
           WHERE t.project_id = $1::uuid
           ORDER BY t.position ASC, t.created_at DESC`,
          [projectId]
        ),
        queryDb(
          `SELECT * FROM public.project_milestones WHERE project_id = $1::uuid ORDER BY due_date ASC NULLS LAST, created_at ASC`,
          [projectId]
        ),
        queryDb(
          `SELECT f.*, prof.name AS author_name, prof.username AS author_username
           FROM public.project_feedback f
           LEFT JOIN public.profiles prof ON prof.id = f.author_id
           WHERE f.project_id = $1::uuid
           ORDER BY f.created_at DESC`,
          [projectId]
        ),
        queryDb(
          `SELECT r.*, prof.name AS added_by_name
           FROM public.project_resources r
           LEFT JOIN public.profiles prof ON prof.id = r.added_by
           WHERE r.project_id = $1::uuid
           ORDER BY r.created_at DESC`,
          [projectId]
        ),
        queryDb(
          `SELECT a.*, prof.name AS actor_name
           FROM public.collab_activity_logs a
           LEFT JOIN public.profiles prof ON prof.id = a.actor_id
           WHERE a.entity_type = 'project' AND a.entity_id = $1::uuid
           ORDER BY a.created_at DESC LIMIT 30`,
          [projectId]
        ),
        queryDb(
          `SELECT 1 FROM public.saved_projects WHERE user_id = $1::uuid AND project_id = $2::uuid LIMIT 1`,
          [auth.userId, projectId]
        ),
        myRole === "owner" || myRole === "admin"
          ? queryDb(
              `SELECT sa.*, prof.name AS applicant_name, prof.username AS applicant_username, prof.avatar_url AS applicant_avatar
               FROM public.squad_applications sa
               LEFT JOIN public.profiles prof ON prof.id = sa.applicant_id
               WHERE sa.project_id = $1::uuid
               ORDER BY sa.created_at DESC`,
              [projectId]
            )
          : Promise.resolve({ rows: [] }),
      ]);

    return NextResponse.json({
      success: true,
      project: { ...project, is_saved: savedRes.rows.length > 0 },
      myRole,
      members: membersRes.rows,
      tasks: myRole ? tasksRes.rows : [],
      milestones: milestonesRes.rows,
      feedback: feedbackRes.rows,
      resources: myRole ? resourcesRes.rows : [],
      activity: myRole ? activityRes.rows : [],
      applications: appsRes.rows,
    });
  } catch (err: any) {
    console.error("[EdBuild Project GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load project workspace" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) {
      return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });
    }

    const role = await getProjectRole(projectId, auth.userId);
    if (role !== "owner" && role !== "admin") {
      return NextResponse.json({ success: false, error: "Forbidden: Only project owner or admin can update settings" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const updates: string[] = ["updated_at = NOW()"];
    const values: any[] = [projectId];

    if (body.name !== undefined) {
      const name = sanitizeText(body.name, 140);
      if (name.length < 3) return NextResponse.json({ success: false, error: "Project name too short" }, { status: 400 });
      values.push(name);
      updates.push(`name = $${values.length}`);
    }
    if (body.shortDescription !== undefined || body.short_description !== undefined) {
      values.push(sanitizeText(body.shortDescription ?? body.short_description, 500));
      updates.push(`short_description = $${values.length}`);
    }
    if (body.problemStatement !== undefined || body.problem_statement !== undefined) {
      values.push(sanitizeText(body.problemStatement ?? body.problem_statement, 3000));
      updates.push(`problem_statement = $${values.length}`);
    }
    if (body.proposedSolution !== undefined || body.proposed_solution !== undefined) {
      values.push(sanitizeText(body.proposedSolution ?? body.proposed_solution, 3000));
      updates.push(`proposed_solution = $${values.length}`);
    }
    if (body.category !== undefined && PROJECT_CATEGORIES.includes(body.category)) {
      values.push(body.category);
      updates.push(`category = $${values.length}`);
    }
    if (body.stage !== undefined && PROJECT_STAGES.includes(body.stage)) {
      values.push(body.stage);
      updates.push(`stage = $${values.length}`);
    }
    if (body.requiredSkills !== undefined || body.required_skills !== undefined) {
      values.push(sanitizeStringArray(body.requiredSkills ?? body.required_skills, 20, 50));
      updates.push(`required_skills = $${values.length}::text[]`);
    }
    if (body.techStack !== undefined || body.tech_stack !== undefined) {
      values.push(sanitizeStringArray(body.techStack ?? body.tech_stack, 20, 50));
      updates.push(`tech_stack = $${values.length}::text[]`);
    }
    if (body.teamSize !== undefined || body.team_size !== undefined) {
      const ts = Math.min(50, Math.max(1, parseInt(String(body.teamSize ?? body.team_size), 10) || 4));
      values.push(ts);
      updates.push(`team_size = $${values.length}`);
    }
    if (body.visibility === "public" || body.visibility === "private") {
      values.push(body.visibility);
      updates.push(`visibility = $${values.length}`);
    }
    if (body.githubUrl !== undefined || body.github_url !== undefined) {
      values.push(sanitizeHttpsUrl(body.githubUrl ?? body.github_url));
      updates.push(`github_url = $${values.length}`);
    }
    if (body.demoUrl !== undefined || body.demo_url !== undefined) {
      values.push(sanitizeHttpsUrl(body.demoUrl ?? body.demo_url));
      updates.push(`demo_url = $${values.length}`);
    }
    if (typeof body.isPublishedToPortfolio === "boolean") {
      values.push(body.isPublishedToPortfolio);
      updates.push(`is_published_to_portfolio = $${values.length}`);
    }

    const { rows } = await queryDb(
      `UPDATE public.edbuild_projects SET ${updates.join(", ")} WHERE id = $1::uuid RETURNING *`,
      values
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    if (body.isPublishedToPortfolio === true) {
      // Sync to student_projects for portfolio visibility
      await queryDb(
        `INSERT INTO public.student_projects (id, user_id, title, description, github_url, live_url, tech_stack, is_published)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::text[], true)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           github_url = EXCLUDED.github_url,
           live_url = EXCLUDED.live_url,
           tech_stack = EXCLUDED.tech_stack,
           is_published = true`,
        [
          rows[0].id,
          auth.userId,
          rows[0].name,
          rows[0].short_description,
          rows[0].github_url,
          rows[0].demo_url,
          rows[0].tech_stack || [],
        ]
      ).catch(() => {});
    }

    await logCollabActivity("project", projectId, auth.userId, "project.updated", {
      stage: rows[0].stage,
      visibility: rows[0].visibility,
    });

    return NextResponse.json({ success: true, project: rows[0] });
  } catch (err: any) {
    console.error("[EdBuild Project PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update project" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) {
      return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });
    }

    const role = await getProjectRole(projectId, auth.userId);
    if (role !== "owner") {
      return NextResponse.json({ success: false, error: "Forbidden: Only the project owner can delete this project" }, { status: 403 });
    }

    const { rowCount } = await queryDb(`DELETE FROM public.edbuild_projects WHERE id = $1::uuid`, [projectId]);
    if (!rowCount) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    return NextResponse.json({ success: true, deletedId: projectId });
  } catch (err: any) {
    console.error("[EdBuild Project DELETE Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to delete project" }, { status: 500 });
  }
}
