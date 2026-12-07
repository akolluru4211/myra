import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { createClient } from "@/lib/supabase/server";
import { validateSession } from "@/lib/otp-service";
import { supabase } from "@/lib/supabase";
import { PROBLEM_STATEMENTS_DATA } from "@/lib/projects/problem-statements-data";

export const dynamic = "force-dynamic";

const ORGANIZER_ROLES = [
  "ADMIN",
  "SUPER_ADMIN",
  "FOUNDER",
  "EXECUTIVE",
  "COLLEGE_ADMIN",
  "PLACEMENT_OFFICER",
  "TEACHER",
];

async function resolveAuthUser(req: NextRequest): Promise<{ userId: string; role: string; name?: string } | null> {
  try {
    const supabaseServer = createClient();
    const { data: { user } } = await supabaseServer.auth.getUser();
    if (user?.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_admin, is_teacher, name")
        .eq("id", user.id)
        .maybeSingle();
      const effectiveRole = profile?.is_admin
        ? "ADMIN"
        : profile?.is_teacher
        ? "TEACHER"
        : (profile?.role || "CLIENT");
      return { userId: user.id, role: effectiveRole, name: profile?.name || user.email || "Organizer" };
    }

    const sessionCookie =
      req.cookies.get("edworld_session")?.value ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (sessionCookie) {
      const sess = validateSession(sessionCookie);
      if (sess.valid && sess.userId) {
        return { userId: sess.userId, role: sess.role || "CLIENT" };
      }
    }
  } catch (err) {
    console.error("[EdBuild Cohorts Auth Error]:", err);
  }
  return null;
}

function generateCohortCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "BATCH-";
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function GET(req: NextRequest) {
  try {
    const joinCode = req.nextUrl.searchParams.get("joinCode")?.trim().toUpperCase();
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      // 1. Public-safe single cohort lookup by joinCode (for students joining via shareable link)
      if (joinCode) {
        const res = await client.query(
          `SELECT id, title, brief_id, problem_statement, deadline, join_code, organizer_name, created_at
           FROM public.edbuild_cohorts
           WHERE UPPER(join_code) = $1
           LIMIT 1;`,
          [joinCode]
        );
        if (res.rows.length === 0) {
          return NextResponse.json({ success: false, error: "Cohort invite link not found or expired." }, { status: 404 });
        }
        return NextResponse.json({ success: true, cohort: res.rows[0] });
      }

      // 2. Organizer cohort dashboard view (strict RBAC check)
      const auth = await resolveAuthUser(req);
      if (!auth || !ORGANIZER_ROLES.includes(auth.role.toUpperCase())) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Faculty mentor or organizer clearance required." },
          { status: 403 }
        );
      }

      const cohortsRes = await client.query(
        `SELECT * FROM public.edbuild_cohorts ORDER BY created_at DESC LIMIT 25;`
      );

      // Fetch teams belonging to any cohort, keeping private draft contributions excluded
      const teamsRes = await client.query(
        `SELECT
           g.id,
           g.name,
           g.cohort_id,
           g.brief_id,
           g.status,
           g.leader_name,
           g.leader_email,
           g.current_members_count,
           g.team_size,
           g.milestones,
           g.first_milestone_at,
           g.submission_repo_url,
           g.submission_live_url,
           g.submitted_at,
           g.review_checks,
           g.reviewer_feedback,
           g.reviewed_at,
           g.created_at,
           COALESCE(
             json_agg(
               json_build_object(
                 'user_id', m.user_id,
                 'name', m.name,
                 'email', m.email,
                 'role', m.role,
                 'has_contribution', (m.individual_contribution IS NOT NULL AND LENGTH(TRIM(m.individual_contribution)) > 0)
               )
             ) FILTER (WHERE m.id IS NOT NULL), '[]'
           ) as members
         FROM public.edbuild_groups g
         LEFT JOIN public.edbuild_members m ON m.group_id = g.id
         WHERE g.cohort_id IS NOT NULL
         GROUP BY g.id
         ORDER BY g.created_at DESC;`
      );

      return NextResponse.json({
        success: true,
        cohorts: cohortsRes.rows,
        teams: teamsRes.rows,
      });
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdBuild Cohorts:GET] Error:", err);
    return NextResponse.json({ success: false, error: err.message || "Failed to load cohorts" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAuthUser(req);
    if (!auth || !ORGANIZER_ROLES.includes(auth.role.toUpperCase())) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Only authorized organizers or mentors can create cohorts." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { title, brief_id, problem_statement, deadline } = body;

    if (!title || !brief_id) {
      return NextResponse.json(
        { success: false, error: "Cohort title and project brief are required." },
        { status: 400 }
      );
    }

    const brief = PROBLEM_STATEMENTS_DATA.find((b) => b.id === brief_id);
    const resolvedProblemStatement = (problem_statement || brief?.problemStatement || "").trim();
    if (!resolvedProblemStatement) {
      return NextResponse.json({ success: false, error: "Valid project brief is required." }, { status: 400 });
    }

    const joinCode = generateCohortCode();
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      const res = await client.query(
        `INSERT INTO public.edbuild_cohorts (
           title, brief_id, problem_statement, deadline, join_code, organizer_id, organizer_name, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6::uuid, $7, NOW(), NOW())
         RETURNING *;`,
        [
          title.trim(),
          brief_id,
          resolvedProblemStatement,
          deadline ? new Date(deadline).toISOString() : null,
          joinCode,
          auth.userId,
          auth.name || "Faculty Mentor",
        ]
      );

      return NextResponse.json({
        success: true,
        cohort: res.rows[0],
        joinUrl: `/edbuild?cohort=${joinCode}`,
      });
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdBuild Cohorts:POST] Error:", err);
    return NextResponse.json({ success: false, error: err.message || "Failed to create cohort" }, { status: 500 });
  }
}
