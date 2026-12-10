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

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const taskId = params.id;
    if (!isValidUuid(taskId)) return NextResponse.json({ success: false, error: "Invalid task ID" }, { status: 400 });

    const { rows: existingRows } = await queryDb(
      `SELECT * FROM public.project_tasks WHERE id = $1::uuid LIMIT 1`,
      [taskId]
    );
    const existing = existingRows[0];
    if (!existing) return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });

    const role = await getProjectRole(existing.project_id, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const updates: string[] = ["updated_at = NOW()"];
    const values: any[] = [taskId];

    if (body.title !== undefined) {
      const t = sanitizeText(body.title, 200);
      if (t.length < 2) return NextResponse.json({ success: false, error: "Task title too short" }, { status: 400 });
      values.push(t);
      updates.push(`title = $${values.length}`);
    }
    if (body.description !== undefined) {
      values.push(sanitizeText(body.description, 2000));
      updates.push(`description = $${values.length}`);
    }
    if (["todo", "in_progress", "in_review", "completed"].includes(body.status)) {
      values.push(body.status);
      updates.push(`status = $${values.length}`);
    }
    if (["low", "medium", "high", "urgent"].includes(body.priority)) {
      values.push(body.priority);
      updates.push(`priority = $${values.length}`);
    }
    if (body.assigneeId !== undefined || body.assignee_id !== undefined) {
      const a = body.assigneeId ?? body.assignee_id;
      values.push(isValidUuid(a) ? a : null);
      updates.push(`assignee_id = $${values.length}::uuid`);
    }
    if (body.position !== undefined && Number.isFinite(Number(body.position))) {
      values.push(Number(body.position));
      updates.push(`position = $${values.length}`);
    }
    if (typeof body.comment === "string" && body.comment.trim()) {
      const newComment = {
        id: `c-${Date.now()}`,
        authorId: auth.userId,
        text: sanitizeText(body.comment, 1000),
        createdAt: new Date().toISOString(),
      };
      values.push(JSON.stringify([newComment]));
      updates.push(`comments = COALESCE(comments, '[]'::jsonb) || $${values.length}::jsonb`);
    }

    const { rows } = await queryDb(
      `UPDATE public.project_tasks SET ${updates.join(", ")} WHERE id = $1::uuid RETURNING *`,
      values
    );
    const updated = rows[0];
    const progressPct = await recomputeProjectProgress(existing.project_id);

    if (body.status && body.status !== existing.status) {
      await logCollabActivity("project", existing.project_id, auth.userId, "task.status_changed", {
        taskId,
        title: updated.title,
        status: updated.status,
      });
      if (updated.assignee_id && updated.assignee_id !== auth.userId) {
        await emitCollabNotification({
          userId: updated.assignee_id,
          type: "task_status",
          title: "Task Status Updated",
          message: `"${updated.title}" moved to ${updated.status.replace("_", " ")}.`,
          link: `/edbuild/projects/${existing.project_id}`,
        });
      }
    }

    return NextResponse.json({ success: true, task: updated, progressPct });
  } catch (err: any) {
    console.error("[EdBuild Task PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const taskId = params.id;
    if (!isValidUuid(taskId)) return NextResponse.json({ success: false, error: "Invalid task ID" }, { status: 400 });

    const { rows } = await queryDb(`SELECT project_id FROM public.project_tasks WHERE id = $1::uuid LIMIT 1`, [taskId]);
    if (!rows[0]) return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });

    const role = await getProjectRole(rows[0].project_id, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    await queryDb(`DELETE FROM public.project_tasks WHERE id = $1::uuid`, [taskId]);
    const progressPct = await recomputeProjectProgress(rows[0].project_id);

    return NextResponse.json({ success: true, deletedId: taskId, progressPct });
  } catch (err: any) {
    console.error("[EdBuild Task DELETE Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to delete task" }, { status: 500 });
  }
}
