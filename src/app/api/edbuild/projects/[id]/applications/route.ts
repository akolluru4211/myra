import { NextRequest, NextResponse } from "next/server";
import { getDbPool, queryDb } from "@/lib/db-server";
import {
  emitCollabNotification,
  getProjectRole,
  isValidUuid,
  logCollabActivity,
  requireCollabAuth,
  sanitizeHttpsUrl,
  sanitizeStringArray,
  sanitizeText,
} from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: projRows } = await queryDb(
      `SELECT id, name, owner_id, visibility, team_size FROM public.edbuild_projects WHERE id = $1::uuid LIMIT 1`,
      [projectId]
    );
    const project = projRows[0];
    if (!project) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    if (project.visibility === "private") {
      return NextResponse.json({ success: false, error: "Cannot apply to a private project without an invitation" }, { status: 403 });
    }

    const existingRole = await getProjectRole(projectId, auth.userId);
    if (existingRole) {
      return NextResponse.json({ success: false, error: "You are already a member of this project." }, { status: 409 });
    }

    const body = await req.json().catch(() => ({}));
    const roleTitle = sanitizeText(body.roleTitle ?? body.role_title ?? "Contributor", 80) || "Contributor";
    const intro = sanitizeText(body.intro ?? body.message, 1000);
    const skills = sanitizeStringArray(body.skills, 15, 40);
    const portfolioUrl = sanitizeHttpsUrl(body.portfolioUrl ?? body.portfolio_url) || "";

    try {
      const { rows } = await queryDb(
        `INSERT INTO public.squad_applications (project_id, applicant_id, role_title, intro, skills, portfolio_url, status)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5::text[], $6, 'pending')
         RETURNING *`,
        [projectId, auth.userId, roleTitle, intro, skills, portfolioUrl]
      );

      await emitCollabNotification({
        userId: project.owner_id,
        type: "project_application",
        title: `New application for ${project.name}`,
        message: `A student applied for ${roleTitle}.`,
        link: `/edbuild/projects/${projectId}`,
        dedupeKey: `proj-app-${rows[0].id}`,
      });

      return NextResponse.json({ success: true, application: rows[0] }, { status: 201 });
    } catch (dbErr: any) {
      if (dbErr?.code === "23505") {
        return NextResponse.json({ success: false, error: "You already have a pending application for this project." }, { status: 409 });
      }
      throw dbErr;
    }
  } catch (err: any) {
    console.error("[EdBuild Project Apply POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to submit application" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const projectId = params.id;
    if (!isValidUuid(projectId)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const applicationId = body.applicationId;
    const status = body.status; // accepted | rejected | withdrawn
    if (!isValidUuid(applicationId) || !["accepted", "rejected", "withdrawn"].includes(status)) {
      return NextResponse.json({ success: false, error: "Invalid applicationId or status" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      const appRes = await client.query(
        `SELECT * FROM public.squad_applications WHERE id = $1::uuid AND project_id = $2::uuid FOR UPDATE`,
        [applicationId, projectId]
      );
      const app = appRes.rows[0];
      if (!app) {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
      }

      if (status === "withdrawn") {
        if (app.applicant_id !== auth.userId) {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
        }
      } else {
        const role = await getProjectRole(projectId, auth.userId);
        if (role !== "owner" && role !== "admin") {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Forbidden: Only project owner or admin can review applications" }, { status: 403 });
        }
      }

      if (app.status !== "pending") {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: `Application already ${app.status}` }, { status: 409 });
      }

      if (status === "accepted") {
        const projLock = await client.query(
          `SELECT id, name, team_size FROM public.edbuild_projects WHERE id = $1::uuid FOR UPDATE`,
          [projectId]
        );
        const proj = projLock.rows[0];
        const countRes = await client.query(
          `SELECT count(*)::int AS cnt FROM public.project_members WHERE project_id = $1::uuid`,
          [projectId]
        );
        if (countRes.rows[0].cnt >= proj.team_size) {
          await client.query("ROLLBACK");
          return NextResponse.json({ success: false, error: "Project team capacity is already full." }, { status: 409 });
        }

        await client.query(
          `INSERT INTO public.project_members (project_id, user_id, role, contribution_summary)
           VALUES ($1::uuid, $2::uuid, 'member', $3)
           ON CONFLICT (project_id, user_id) DO NOTHING`,
          [projectId, app.applicant_id, app.role_title]
        );
      }

      const updRes = await client.query(
        `UPDATE public.squad_applications SET status = $1, updated_at = NOW() WHERE id = $2::uuid RETURNING *`,
        [status, applicationId]
      );
      await client.query("COMMIT");

      if (status === "accepted" || status === "rejected") {
        await emitCollabNotification({
          userId: app.applicant_id,
          type: `project_application_${status}`,
          title: `Project application ${status}`,
          message: `Your application for ${app.role_title} was ${status}.`,
          link: `/edbuild/projects/${projectId}`,
          dedupeKey: `proj-app-decision-${applicationId}-${status}`,
        });
      }
      if (status === "accepted") {
        await logCollabActivity("project", projectId, auth.userId, "member.accepted", {
          memberId: app.applicant_id,
          roleTitle: app.role_title,
        });
      }

      return NextResponse.json({ success: true, application: updRes.rows[0] });
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdBuild Project App PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update application" }, { status: 500 });
  }
}
