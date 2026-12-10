import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  emitCollabNotification,
  getProjectRole,
  isValidUuid,
  logCollabActivity,
  requireCollabAuth,
  sanitizeText,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

const FEEDBACK_TYPES = ["product_idea", "ui_design", "prototype", "technical", "research", "startup_validation"];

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

    const { rows: feedback } = await queryDb(
      `SELECT f.*, prof.name AS author_name, prof.username AS author_username
       FROM public.project_feedback f
       LEFT JOIN public.profiles prof ON prof.id = f.author_id
       WHERE f.project_id = $1::uuid
       ORDER BY f.created_at DESC`,
      [projectId]
    );
    return NextResponse.json({ success: true, feedback });
  } catch (err: any) {
    console.error("[EdBuild Feedback GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load feedback" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: projRows } = await queryDb(
      `SELECT id, name, owner_id, visibility FROM public.edbuild_projects WHERE id = $1::uuid LIMIT 1`,
      [projectId]
    );
    const project = projRows[0];
    if (!project) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    const role = await getProjectRole(projectId, auth.userId);
    if (project.visibility === "private" && !role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const feedbackType = FEEDBACK_TYPES.includes(body.feedbackType ?? body.feedback_type)
      ? (body.feedbackType ?? body.feedback_type)
      : "product_idea";
    const content = sanitizeText(body.content, 3000);
    if (content.length < 3) return NextResponse.json({ success: false, error: "Feedback content is required" }, { status: 400 });

    const { rows } = await queryDb(
      `INSERT INTO public.project_feedback (project_id, author_id, feedback_type, content)
       VALUES ($1::uuid, $2::uuid, $3, $4) RETURNING *`,
      [projectId, auth.userId, feedbackType, content]
    );

    await logCollabActivity("project", projectId, auth.userId, "feedback.posted", { feedbackType });
    if (project.owner_id !== auth.userId) {
      await emitCollabNotification({
        userId: project.owner_id,
        type: "project_feedback",
        title: `New feedback on ${project.name}`,
        message: content.slice(0, 140),
        link: `/edbuild/projects/${projectId}`,
      });
    }

    return NextResponse.json({ success: true, feedback: rows[0] }, { status: 201 });
  } catch (err: any) {
    console.error("[EdBuild Feedback POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to post feedback" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const feedbackId = body.feedbackId;
    if (!isValidUuid(feedbackId)) return NextResponse.json({ success: false, error: "Invalid feedback ID" }, { status: 400 });

    const { rows: existingRows } = await queryDb(
      `SELECT * FROM public.project_feedback WHERE id = $1::uuid AND project_id = $2::uuid LIMIT 1`,
      [feedbackId, projectId]
    );
    const existing = existingRows[0];
    if (!existing) return NextResponse.json({ success: false, error: "Feedback not found" }, { status: 404 });

    const role = await getProjectRole(projectId, auth.userId);
    const updates: string[] = ["updated_at = NOW()"];
    const values: any[] = [feedbackId];

    if (typeof body.isHelpful === "boolean" || body.status === "open" || body.status === "resolved") {
      if (role !== "owner" && role !== "admin") {
        return NextResponse.json({ success: false, error: "Forbidden: Only project owners/admins can resolve or mark helpful" }, { status: 403 });
      }
      if (typeof body.isHelpful === "boolean") {
        values.push(body.isHelpful);
        updates.push(`is_helpful = $${values.length}`);
      }
      if (body.status === "open" || body.status === "resolved") {
        values.push(body.status);
        updates.push(`status = $${values.length}`);
      }
    }

    if (typeof body.reply === "string" && body.reply.trim()) {
      const replyObj = {
        id: `rep-${Date.now()}`,
        authorId: auth.userId,
        text: sanitizeText(body.reply, 1500),
        createdAt: new Date().toISOString(),
      };
      values.push(JSON.stringify([replyObj]));
      updates.push(`replies = COALESCE(replies, '[]'::jsonb) || $${values.length}::jsonb`);
    }

    const { rows } = await queryDb(
      `UPDATE public.project_feedback SET ${updates.join(", ")} WHERE id = $1::uuid RETURNING *`,
      values
    );

    return NextResponse.json({ success: true, feedback: rows[0] });
  } catch (err: any) {
    console.error("[EdBuild Feedback PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update feedback" }, { status: 500 });
  }
}
