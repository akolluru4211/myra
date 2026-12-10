import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import {
  emitCollabNotification,
  getSquadRole,
  isValidUuid,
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

    const role = await getSquadRole(squadId, auth.userId);
    if (role !== "owner" && role !== "admin") {
      return NextResponse.json({ success: false, error: "Forbidden: Only squad owner or admin can view applications" }, { status: 403 });
    }

    const { rows: applications } = await queryDb(
      `SELECT sa.*, prof.name AS applicant_name, prof.username AS applicant_username, prof.avatar_url AS applicant_avatar
       FROM public.squad_applications sa
       LEFT JOIN public.profiles prof ON prof.id = sa.applicant_id
       WHERE sa.squad_id = $1::uuid
       ORDER BY sa.created_at DESC`,
      [squadId]
    );
    return NextResponse.json({ success: true, applications });
  } catch (err: any) {
    console.error("[EdSquad Applications GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load applications" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const squadId = params.id;
    if (!isValidUuid(squadId)) return NextResponse.json({ success: false, error: "Invalid squad ID" }, { status: 400 });

    const { rows: squadRows } = await queryDb(
      `SELECT id, name, owner_id, visibility FROM public.squads WHERE id = $1::uuid LIMIT 1`,
      [squadId]
    );
    const squad = squadRows[0];
    if (!squad) return NextResponse.json({ success: false, error: "Squad not found" }, { status: 404 });
    if (squad.visibility === "private") {
      return NextResponse.json({ success: false, error: "Cannot apply to a private squad" }, { status: 403 });
    }

    const existingRole = await getSquadRole(squadId, auth.userId);
    if (existingRole) {
      return NextResponse.json({ success: false, error: "You are already a member of this squad." }, { status: 409 });
    }

    const body = await req.json().catch(() => ({}));
    const roleTitle = sanitizeText(body.roleTitle ?? body.role_title ?? "Member", 80) || "Member";
    const intro = sanitizeText(body.intro ?? body.message, 1200);
    const skills = sanitizeStringArray(body.skills, 15, 40);
    const portfolioUrl = sanitizeHttpsUrl(body.portfolioUrl ?? body.portfolio_url) || "";

    try {
      const { rows } = await queryDb(
        `INSERT INTO public.squad_applications (squad_id, applicant_id, role_title, intro, skills, portfolio_url, status)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5::text[], $6, 'pending')
         RETURNING *`,
        [squadId, auth.userId, roleTitle, intro, skills, portfolioUrl]
      );

      await emitCollabNotification({
        userId: squad.owner_id,
        type: "squad_application",
        title: `New application for ${squad.name}`,
        message: `A student applied for ${roleTitle}.`,
        link: `/squads/${squadId}`,
        dedupeKey: `squad-app-${rows[0].id}`,
      });

      return NextResponse.json({ success: true, application: rows[0] }, { status: 201 });
    } catch (dbErr: any) {
      if (dbErr?.code === "23505") {
        return NextResponse.json({ success: false, error: "You already have a pending application for this squad." }, { status: 409 });
      }
      throw dbErr;
    }
  } catch (err: any) {
    console.error("[EdSquad Applications POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to submit application" }, { status: 500 });
  }
}
