import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const [appsRes, invRes] = await Promise.all([
      queryDb(
        `SELECT sa.*, s.name AS squad_name, p.name AS project_name
         FROM public.squad_applications sa
         LEFT JOIN public.squads s ON s.id = sa.squad_id
         LEFT JOIN public.edbuild_projects p ON p.id = sa.project_id
         WHERE sa.applicant_id = $1::uuid
         ORDER BY sa.created_at DESC`,
        [auth.userId]
      ),
      queryDb(
        `SELECT si.*, s.name AS squad_name, s.purpose AS squad_purpose, prof.name AS inviter_name
         FROM public.squad_invitations si
         LEFT JOIN public.squads s ON s.id = si.squad_id
         LEFT JOIN public.profiles prof ON prof.id = si.inviter_id
         WHERE si.invitee_id = $1::uuid
         ORDER BY si.created_at DESC`,
        [auth.userId]
      ),
    ]);

    return NextResponse.json({
      success: true,
      applications: appsRes.rows,
      invitations: invRes.rows,
    });
  } catch (err: any) {
    console.error("[EdSquad MyActivity GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load activity" }, { status: 500 });
  }
}
