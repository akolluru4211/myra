import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { createClient } from "@/lib/supabase/server";
import { validateSession } from "@/lib/otp-service";
import { trackEdBuildEvent } from "@/lib/analytics/edbuild-analytics";

export const dynamic = "force-dynamic";

async function resolveCurrentUser(req: NextRequest): Promise<{ userId: string; role: string } | null> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_admin, is_teacher")
        .eq("id", user.id)
        .maybeSingle();
      const role = profile?.is_admin
        ? "ADMIN"
        : profile?.is_teacher
        ? "TEACHER"
        : (profile?.role || "CLIENT");
      return { userId: user.id, role };
    }

    const sessionCookie = req.cookies.get("edworld_session")?.value;
    if (sessionCookie) {
      const sess = validateSession(sessionCookie);
      if (sess.valid && sess.userId) {
        return { userId: sess.userId, role: sess.role || "CLIENT" };
      }
    }
  } catch {}
  return null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: { groupId: string } }
) {
  try {
    const groupId = params.groupId;
    if (!groupId) {
      return NextResponse.json({ success: false, error: "Missing groupId" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      // 1. Fetch group with cohort metadata
      const groupRes = await client.query(
        `SELECT g.*,
                c.title as cohort_title,
                c.deadline as cohort_deadline,
                c.join_code as cohort_join_code,
                c.organizer_name as cohort_organizer_name
         FROM public.edbuild_groups g
         LEFT JOIN public.edbuild_cohorts c ON c.id = g.cohort_id
         WHERE g.id = $1::uuid LIMIT 1;`,
        [groupId]
      );

      if (groupRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "EdBuild group not found" },
          { status: 404 }
        );
      }

      const group = groupRes.rows[0];
      const auth = await resolveCurrentUser(req);

      // 2. Fetch members with username & updated avatar from profiles table
      const membersRes = await client.query(
        `SELECT 
           m.*, 
           COALESCE(p.username, '') as username,
           COALESCE(m.avatar_url, p.avatar_url) as avatar_url
         FROM public.edbuild_members m
         LEFT JOIN public.profiles p ON p.id = m.user_id
         WHERE m.group_id = $1::uuid
         ORDER BY m.role DESC, m.joined_at ASC;`,
        [groupId]
      );

      const isMember = Boolean(auth && membersRes.rows.some((m: any) => m.user_id === auth.userId));
      const isReviewer = Boolean(
        auth && ["ADMIN", "SUPER_ADMIN", "FOUNDER", "EXECUTIVE", "COLLEGE_ADMIN", "PLACEMENT_OFFICER", "TEACHER"].includes(auth.role.toUpperCase())
      );

      // Check private workspace access boundary
      if (group.access_type === "private" && !isMember && !isReviewer) {
        return NextResponse.json(
          { success: false, error: "Forbidden: This workspace is private. Only accepted team members may access activity." },
          { status: 403 }
        );
      }

      // Redact private draft individual contributions for non-members/non-reviewers
      const sanitizedMembers = membersRes.rows.map((m: any) => {
        if (isMember || isReviewer || (auth && m.user_id === auth.userId)) {
          return m;
        }
        const { individual_contribution, ...rest } = m;
        return rest;
      });

      // Redact private reviewer feedback for non-members/non-reviewers
      const canReadReview = isMember || isReviewer;
      const reviewHistory = canReadReview ? await client.query(
        "SELECT event, at, feedback, notes FROM public.edbuild_review_history WHERE group_id = $1::uuid ORDER BY at DESC, id DESC LIMIT 50",
        [groupId]
      ) : null;
      const sanitizedGroup = canReadReview
        ? { ...group, review_history: reviewHistory?.rows ?? [] }
        : { ...group, reviewer_feedback: null, review_checks: null, review_history: [] };

      // 3. Fetch messages
      const messagesRes = await client.query(
        `SELECT * FROM public.edbuild_messages WHERE group_id = $1::uuid ORDER BY created_at ASC;`,
        [groupId]
      );

      // 4. Check if certificates exist
      const certsRes = await client.query(
        `SELECT * FROM public.edbuild_certificates WHERE group_id = $1::uuid;`,
        [groupId]
      );

      // 5. Check if current user already linked this project to career_evidence
      let myEvidence: any = null;
      if (auth?.userId) {
        const evRes = await client.query(
          `SELECT * FROM public.career_evidence WHERE user_id = $1::uuid AND edbuild_group_id = $2::uuid LIMIT 1;`,
          [auth.userId, groupId]
        );
        myEvidence = evRes.rows[0] || null;
      }

      return NextResponse.json({
        success: true,
        group: sanitizedGroup,
        members: sanitizedMembers,
        messages: isMember || isReviewer ? messagesRes.rows : messagesRes.rows.filter((message) => message.message_type !== "system"),
        certificates: certsRes.rows,
        myEvidence,
      });
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdBuildGroup:GET] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch group details" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { groupId: string } }
) {
  try {
    const groupId = params.groupId;
    const auth = await resolveCurrentUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: "Unauthorized: Login required." }, { status: 401 });
    }

    const body = await req.json();
    const { action } = body;

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      const groupRes = await client.query(`SELECT * FROM public.edbuild_groups WHERE id = $1::uuid LIMIT 1;`, [groupId]);
      if (groupRes.rows.length === 0) {
        return NextResponse.json({ success: false, error: "Team not found." }, { status: 404 });
      }
      const group = groupRes.rows[0];

      const memberRes = await client.query(
        `SELECT * FROM public.edbuild_members WHERE group_id = $1::uuid AND user_id = $2::uuid LIMIT 1;`,
        [groupId, auth.userId]
      );
      if (memberRes.rows.length === 0 && group.leader_id !== auth.userId) {
        return NextResponse.json(
          { success: false, error: "Only team members can update milestones or contributions." },
          { status: 403 }
        );
      }

      if (action === "toggle_milestone") {
        const { milestoneId } = body;
        const currentMilestones: any[] = Array.isArray(group.milestones) && group.milestones.length > 0
          ? group.milestones
          : [
              { id: "ms-1", title: "Milestone 1: Architecture & Repo Setup", description: "Initialize repository, core data model, and team roles.", completed: false, completed_at: null },
              { id: "ms-2", title: "Milestone 2: Core Build & Integration", description: "Implement the main workflow and verify end-to-end behavior.", completed: false, completed_at: null },
              { id: "ms-3", title: "Milestone 3: Working Demo & Definition of Done", description: "Deploy live demo, record individual contributions, and submit for review.", completed: false, completed_at: null },
            ];

        const updatedMilestones = currentMilestones.map((m: any) => {
          if (m.id !== milestoneId) return m;
          const nextDone = !Boolean(m.completed);
          return {
            ...m,
            completed: nextDone,
            completed_at: nextDone ? new Date().toISOString() : null,
          };
        });

        const hasAnyCompleted = updatedMilestones.some((m: any) => m.completed);
        const nextStatus =
          hasAnyCompleted && (group.status === "OPEN" || group.status === "FULL")
            ? "IN_PROGRESS"
            : group.status;

        const updatedRes = await client.query(
          `UPDATE public.edbuild_groups
           SET milestones = $1::jsonb,
               status = $2,
               first_milestone_at = CASE WHEN $3 AND first_milestone_at IS NULL THEN NOW() ELSE first_milestone_at END,
               updated_at = NOW()
           WHERE id = $4::uuid
           RETURNING *;`,
          [JSON.stringify(updatedMilestones), nextStatus, hasAnyCompleted, groupId]
        );

        if (hasAnyCompleted) {
          await trackEdBuildEvent({
            eventType: "edbuild_first_milestone_completed",
            userId: auth.userId,
            groupId,
            briefId: group.brief_id || null,
            cohortId: group.cohort_id || null,
          });
        }

        return NextResponse.json({
          success: true,
          group: updatedRes.rows[0],
        });
      }

      if (action === "save_contribution") {
        const contributionText = typeof body.individual_contribution === "string"
          ? body.individual_contribution.trim()
          : "";
        const skills = Array.isArray(body.contribution_skills)
          ? body.contribution_skills.map((s: any) => String(s).trim()).filter(Boolean)
          : [];

        const updatedMember = await client.query(
          `UPDATE public.edbuild_members
           SET individual_contribution = $1,
               contribution_skills = $2::text[],
               contribution_updated_at = NOW()
           WHERE group_id = $3::uuid AND user_id = $4::uuid
           RETURNING *;`,
          [contributionText, skills, groupId, auth.userId]
        );

        return NextResponse.json({
          success: true,
          member: updatedMember.rows[0] || null,
          message: "Your personal contribution has been saved.",
        });
      }

      return NextResponse.json({ success: false, error: "Unsupported action." }, { status: 400 });
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdBuildGroup:PATCH] Error:", err);
    return NextResponse.json({ success: false, error: err.message || "Failed to update project" }, { status: 500 });
  }
}
