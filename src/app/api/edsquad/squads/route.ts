import { NextRequest, NextResponse } from "next/server";
import { getDbPool, queryDb } from "@/lib/db-server";
import {
  isValidUuid,
  logCollabActivity,
  requireCollabAuth,
  sanitizeStringArray,
  sanitizeText,
  SQUAD_PURPOSES,
} from "@/lib/collab/collab-server";
import { getClientIp, rateLimit } from "@/lib/rate-limiter";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const sp = req.nextUrl.searchParams;
    const scope = sp.get("scope") || "discover"; // discover | my
    const purpose = sanitizeText(sp.get("purpose") || "", 60);
    const search = sanitizeText(sp.get("search") || "", 120).toLowerCase();
    const skill = sanitizeText(sp.get("skill") || "", 60).toLowerCase();
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(sp.get("limit") || "18", 10) || 18));
    const offset = (page - 1) * limit;

    const params: any[] = [auth.userId];
    const where: string[] = [];

    if (scope === "my") {
      where.push(
        `(s.owner_id = $1::uuid OR EXISTS (SELECT 1 FROM public.squad_members sm WHERE sm.squad_id = s.id AND sm.user_id = $1::uuid))`
      );
    } else {
      where.push(`s.visibility = 'public'`);
    }

    if (purpose && purpose !== "All") {
      params.push(purpose);
      where.push(`s.purpose = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(LOWER(s.name) LIKE $${params.length} OR LOWER(s.description) LIKE $${params.length})`);
    }
    if (skill) {
      params.push(skill);
      where.push(`EXISTS (SELECT 1 FROM unnest(s.required_skills) AS sk WHERE LOWER(sk) = $${params.length})`);
    }

    params.push(limit, offset);
    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const { rows } = await queryDb(
      `SELECT s.*,
              prof.name AS owner_name,
              prof.username AS owner_username,
              (SELECT count(*)::int FROM public.squad_members sm WHERE sm.squad_id = s.id) AS member_count,
              EXISTS (SELECT 1 FROM public.squad_members sm WHERE sm.squad_id = s.id AND sm.user_id = $1::uuid) AS is_member
       FROM public.squads s
       LEFT JOIN public.profiles prof ON prof.id = s.owner_id
       ${whereClause}
       ORDER BY s.updated_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return NextResponse.json({ success: true, squads: rows, page, limit });
  } catch (err: any) {
    console.error("[EdSquad Squads GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load squads" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const rl = rateLimit(`edsquad-create:${auth.userId}:${getClientIp(req)}`, { limit: 15, windowMs: 60_000 });
    if (!rl.allowed) return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });

    const name = sanitizeText(body.name, 140);
    const description = sanitizeText(body.description, 1500);
    if (name.length < 3) {
      return NextResponse.json({ success: false, error: "Squad name (3+ chars) is required." }, { status: 400 });
    }

    const rawPurpose = sanitizeText(body.purpose, 60);
    const purpose = SQUAD_PURPOSES.includes(rawPurpose as any) ? rawPurpose : "Hackathons";
    const requiredSkills = sanitizeStringArray(body.requiredSkills ?? body.required_skills, 20, 50);
    const availableRoles = sanitizeStringArray(body.availableRoles ?? body.available_roles, 15, 60);
    const maxTeamSize = Math.min(50, Math.max(1, parseInt(String(body.maxTeamSize ?? body.max_team_size ?? 5), 10) || 5));
    const universityPreference = sanitizeText(body.universityPreference ?? body.university_preference, 160);
    const collaborationMode = ["remote", "in_person", "hybrid"].includes(body.collaborationMode ?? body.collaboration_mode)
      ? (body.collaborationMode ?? body.collaboration_mode)
      : "remote";
    const visibility = body.visibility === "private" ? "private" : "public";
    const linkedProjectId = isValidUuid(body.linkedProjectId ?? body.linked_project_id)
      ? (body.linkedProjectId ?? body.linked_project_id)
      : null;

    const pool = getDbPool();
    const client = await pool.connect();
    let squad: any = null;

    try {
      await client.query("BEGIN");
      const ins = await client.query(
        `INSERT INTO public.squads (
           owner_id, name, description, purpose, required_skills, available_roles,
           max_team_size, university_preference, collaboration_mode, visibility, linked_project_id
         )
         VALUES ($1::uuid, $2, $3, $4, $5::text[], $6::text[], $7, $8, $9, $10, $11::uuid)
         RETURNING *`,
        [
          auth.userId,
          name,
          description,
          purpose,
          requiredSkills,
          availableRoles,
          maxTeamSize,
          universityPreference,
          collaborationMode,
          visibility,
          linkedProjectId,
        ]
      );
      squad = ins.rows[0];

      await client.query(
        `INSERT INTO public.squad_members (squad_id, user_id, role)
         VALUES ($1::uuid, $2::uuid, 'owner')
         ON CONFLICT (squad_id, user_id) DO NOTHING`,
        [squad.id, auth.userId]
      );

      for (const roleTitle of availableRoles) {
        await client.query(
          `INSERT INTO public.squad_roles (squad_id, title, skills) VALUES ($1::uuid, $2, $3::text[])`,
          [squad.id, roleTitle, requiredSkills]
        );
      }

      if (linkedProjectId) {
        await client.query(
          `UPDATE public.edbuild_projects SET squad_id = $1::uuid WHERE id = $2::uuid AND owner_id = $3::uuid`,
          [squad.id, linkedProjectId, auth.userId]
        );
      }

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    await logCollabActivity("squad", squad.id, auth.userId, "squad.created", { name, purpose });

    return NextResponse.json({ success: true, squad }, { status: 201 });
  } catch (err: any) {
    console.error("[EdSquad Squads POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create squad" }, { status: 500 });
  }
}
