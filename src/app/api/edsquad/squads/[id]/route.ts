import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  getSquadRole,
  isValidUuid,
  logCollabActivity,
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

    const squadId = params.id;
    if (!isValidUuid(squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });

    const { rows: squadRows } = await queryDb(
      `SELECT s.*, prof.name AS owner_name, prof.username AS owner_username
       FROM public.squads s
       LEFT JOIN public.profiles prof ON prof.id = s.owner_id
       WHERE s.id = $1::uuid LIMIT 1`,
      [squadId]
    );
    const squad = squadRows[0];
    if (!squad) return NextResponse.json({ success: false, error: "Squad not found" }, { status: 404 });

    const myRole = await getSquadRole(squadId, auth.userId);
    if (squad.visibility === "private" && !myRole) {
      return NextResponse.json({ success: false, error: "Forbidden: Private squad" }, { status: 403 });
    }

    const [membersRes, rolesRes, projectsRes, appsRes] = await Promise.all([
      queryDb(
        `SELECT sm.*, prof.name, prof.username, prof.avatar_url, prof.headline
         FROM public.squad_members sm
         LEFT JOIN public.profiles prof ON prof.id = sm.user_id
         WHERE sm.squad_id = $1::uuid
         ORDER BY CASE sm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, sm.joined_at ASC`,
        [squadId]
      ),
      queryDb(`SELECT * FROM public.squad_roles WHERE squad_id = $1::uuid ORDER BY created_at DESC`, [squadId]),
      queryDb(
        `SELECT id, name, short_description, category, stage, progress_pct
         FROM public.edbuild_projects
         WHERE squad_id = $1::uuid OR id = $2::uuid`,
        [squadId, squad.linked_project_id || null]
      ),
      myRole === "owner" || myRole === "admin"
        ? queryDb(
            `SELECT sa.*, prof.name AS applicant_name, prof.username AS applicant_username
             FROM public.squad_applications sa
             LEFT JOIN public.profiles prof ON prof.id = sa.applicant_id
             WHERE sa.squad_id = $1::uuid
             ORDER BY sa.created_at DESC`,
            [squadId]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    return NextResponse.json({
      success: true,
      squad,
      myRole,
      members: membersRes.rows,
      roles: rolesRes.rows,
      linkedProjects: projectsRes.rows,
      applications: appsRes.rows,
    });
  } catch (err: any) {
    console.error("[EdSquad Squad GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load squad" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const squadId = params.id;
    if (!isValidUuid(squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });

    const role = await getSquadRole(squadId, auth.userId);
    if (!role) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const updates: string[] = ["updated_at = NOW()"];
    const values: any[] = [squadId];

    // Any member can post discussion messages or share resources
    if (typeof body.discussionMessage === "string" && body.discussionMessage.trim()) {
      const msg = {
        id: `d-${Date.now()}`,
        authorId: auth.userId,
        authorName: auth.email ? auth.email.split("@")[0] : "Member",
        text: sanitizeText(body.discussionMessage, 1500),
        createdAt: new Date().toISOString(),
      };
      values.push(JSON.stringify([msg]));
      updates.push(`discussions = COALESCE(discussions, '[]'::jsonb) || $${values.length}::jsonb`);
    }
    if (body.resource && typeof body.resource === "object") {
      const title = sanitizeText(body.resource.title, 150);
      const url = sanitizeHttpsUrl(body.resource.url);
      if (title && url) {
        const resObj = { id: `r-${Date.now()}`, title, url, addedBy: auth.userId, createdAt: new Date().toISOString() };
        values.push(JSON.stringify([resObj]));
        updates.push(`resources = COALESCE(resources, '[]'::jsonb) || $${values.length}::jsonb`);
      }
    }

    // Owner/admin-only settings & announcements
    const isAdminOrOwner = role === "owner" || role === "admin";
    if (
      body.name !== undefined ||
      body.description !== undefined ||
      body.visibility !== undefined ||
      body.maxTeamSize !== undefined ||
      body.availableRoles !== undefined ||
      body.announcement !== undefined
    ) {
      if (!isAdminOrOwner) {
        return NextResponse.json({ success: false, error: "Forbidden: Only owner/admin can change squad settings" }, { status: 403 });
      }
      if (body.name !== undefined) {
        values.push(sanitizeText(body.name, 140));
        updates.push(`name = $${values.length}`);
      }
      if (body.description !== undefined) {
        values.push(sanitizeText(body.description, 1500));
        updates.push(`description = $${values.length}`);
      }
      if (body.visibility === "public" || body.visibility === "private") {
        values.push(body.visibility);
        updates.push(`visibility = $${values.length}`);
      }
      if (body.maxTeamSize !== undefined) {
        values.push(Math.min(50, Math.max(1, parseInt(String(body.maxTeamSize), 10) || 5)));
        updates.push(`max_team_size = $${values.length}`);
      }
      if (body.availableRoles !== undefined) {
        values.push(sanitizeStringArray(body.availableRoles, 15, 60));
        updates.push(`available_roles = $${values.length}::text[]`);
      }
      if (typeof body.announcement === "string" && body.announcement.trim()) {
        const ann = {
          id: `ann-${Date.now()}`,
          authorId: auth.userId,
          text: sanitizeText(body.announcement, 1000),
          createdAt: new Date().toISOString(),
        };
        values.push(JSON.stringify([ann]));
        updates.push(`announcements = COALESCE(announcements, '[]'::jsonb) || $${values.length}::jsonb`);
      }
    }

    const { rows } = await queryDb(
      `UPDATE public.squads SET ${updates.join(", ")} WHERE id = $1::uuid RETURNING *`,
      values
    );
    if (!rows[0]) return NextResponse.json({ success: false, error: "Squad not found" }, { status: 404 });

    await logCollabActivity("squad", squadId, auth.userId, "squad.updated", {});
    return NextResponse.json({ success: true, squad: rows[0] });
  } catch (err: any) {
    console.error("[EdSquad Squad PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update squad" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const squadId = params.id;
    if (!isValidUuid(squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });

    const role = await getSquadRole(squadId, auth.userId);
    if (role !== "owner") {
      return NextResponse.json({ success: false, error: "Forbidden: Only squad owner can delete" }, { status: 403 });
    }

    await queryDb(`DELETE FROM public.squads WHERE id = $1::uuid`, [squadId]);
    return NextResponse.json({ success: true, deletedId: squadId });
  } catch (err: any) {
    console.error("[EdSquad Squad DELETE Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to delete squad" }, { status: 500 });
  }
}
