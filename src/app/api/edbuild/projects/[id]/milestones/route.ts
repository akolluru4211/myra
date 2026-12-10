import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  emitCollabNotification,
  getProjectRole,
  isValidUuid,
  logCollabActivity,
  recomputeProjectProgress,
  requireCollabAuth,
  sanitizeText,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: proj } = await queryDb(`SELECT visibility FROM public.edbuild_projects WHERE id = $1::uuid LIMIT 1`, [projectId]);
    if (!proj[0]) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    const role = await getProjectRole(projectId, auth.userId);
    if (proj[0].visibility === "private" && !role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const { rows: milestones } = await queryDb(
      `SELECT * FROM public.project_milestones WHERE project_id = $1::uuid ORDER BY due_date ASC NULLS LAST, created_at ASC`,
      [projectId]
    );
    return NextResponse.json({ success: true, milestones });
  } catch (err: any) {
    console.error("[EdBuild Milestones GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load milestones" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden: Only project members can add milestones" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const title = sanitizeText(body.title, 200);
    if (title.length < 2) return NextResponse.json({ success: false, error: "Milestone title is required" }, { status: 400 });

    const description = sanitizeText(body.description, 1000);
    const dueRaw = body.dueDate ?? body.due_date ? new Date(body.dueDate ?? body.due_date) : null;
    const dueDate = dueRaw && !Number.isNaN(dueRaw.getTime()) ? dueRaw.toISOString() : null;

    const { rows } = await queryDb(
      `INSERT INTO public.project_milestones (project_id, title, description, due_date)
       VALUES ($1::uuid, $2, $3, $4) RETURNING *`,
      [projectId, title, description, dueDate]
    );
    const progressPct = await recomputeProjectProgress(projectId);
    await logCollabActivity("project", projectId, auth.userId, "milestone.created", { title });

    return NextResponse.json({ success: true, milestone: rows[0], progressPct }, { status: 201 });
  } catch (err: any) {
    console.error("[EdBuild Milestones POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create milestone" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const milestoneId = body.milestoneId;
    if (!isValidUuid(milestoneId)) return NextResponse.json({ success: false, error: "Invalid milestone ID" }, { status: 400 });

    const completed = Boolean(body.completed);
    const { rows } = await queryDb(
      `UPDATE public.project_milestones
       SET completed = $1, completed_at = CASE WHEN $1 THEN NOW() ELSE NULL END
       WHERE id = $2::uuid AND project_id = $3::uuid
       RETURNING *`,
      [completed, milestoneId, projectId]
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Milestone not found" }, { status: 404 });

    const progressPct = await recomputeProjectProgress(projectId);
    await logCollabActivity("project", projectId, auth.userId, completed ? "milestone.completed" : "milestone.reopened", {
      title: rows[0].title,
    });

    if (completed) {
      const { rows: members } = await queryDb<{ user_id: string }>(
        `SELECT user_id FROM public.project_members WHERE project_id = $1::uuid AND user_id <> $2::uuid`,
        [projectId, auth.userId]
      );
      for (const m of members) {
        await emitCollabNotification({
          userId: m.user_id,
          type: "project_milestone",
          title: "Milestone Completed",
          message: `Milestone "${rows[0].title}" was marked completed.`,
          link: `/edbuild/projects/${projectId}`,
        });
      }
    }

    return NextResponse.json({ success: true, milestone: rows[0], progressPct });
  } catch (err: any) {
    console.error("[EdBuild Milestones PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update milestone" }, { status: 500 });
  }
}
