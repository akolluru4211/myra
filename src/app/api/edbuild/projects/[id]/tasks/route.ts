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

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden: Join this project to view tasks" }, { status: 403 });

    const { rows: tasks } = await queryDb(
      `SELECT t.*, prof.name AS assignee_name
       FROM public.project_tasks t
       LEFT JOIN public.profiles prof ON prof.id = t.assignee_id
       WHERE t.project_id = $1::uuid
       ORDER BY t.position ASC, t.created_at DESC`,
      [projectId]
    );

    return NextResponse.json({ success: true, tasks });
  } catch (err: any) {
    console.error("[EdBuild Tasks GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load tasks" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const role = await getProjectRole(projectId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden: Only project members can create tasks" }, { status: 403 });

    const body = await req.json().catch(() => null);
    const title = sanitizeText(body?.title, 200);
    if (title.length < 2) {
      return NextResponse.json({ success: false, error: "Task title is required" }, { status: 400 });
    }

    const description = sanitizeText(body?.description, 2000);
    const status = ["todo", "in_progress", "in_review", "completed"].includes(body?.status) ? body.status : "todo";
    const priority = ["low", "medium", "high", "urgent"].includes(body?.priority) ? body.priority : "medium";
    const assigneeId = isValidUuid(body?.assigneeId ?? body?.assignee_id) ? (body.assigneeId ?? body.assignee_id) : null;
    const deadlineRaw = body?.deadline ? new Date(body.deadline) : null;
    const deadline = deadlineRaw && !Number.isNaN(deadlineRaw.getTime()) ? deadlineRaw.toISOString() : null;

    const { rows } = await queryDb(
      `INSERT INTO public.project_tasks (project_id, title, description, status, priority, assignee_id, deadline, created_by)
       VALUES ($1::uuid, $2, $3, $4, $5, $6::uuid, $7, $8::uuid)
       RETURNING *`,
      [projectId, title, description, status, priority, assigneeId, deadline, auth.userId]
    );

    const progressPct = await recomputeProjectProgress(projectId);
    await logCollabActivity("project", projectId, auth.userId, "task.created", { taskId: rows[0].id, title });

    if (assigneeId && assigneeId !== auth.userId) {
      await emitCollabNotification({
        userId: assigneeId,
        type: "task_assigned",
        title: "New Task Assigned",
        message: `You were assigned "${title}".`,
        link: `/edbuild/projects/${projectId}`,
        dedupeKey: `task-assign-${rows[0].id}-${assigneeId}`,
      });
    }

    return NextResponse.json({ success: true, task: rows[0], progressPct }, { status: 201 });
  } catch (err: any) {
    console.error("[EdBuild Tasks POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create task" }, { status: 500 });
  }
}
