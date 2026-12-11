import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { createClient } from "@/lib/supabase/server";
import { validateSession } from "@/lib/otp-service";
import { trackEdBuildEvent } from "@/lib/analytics/edbuild-analytics";

export const dynamic = "force-dynamic";

async function getUserId(req: NextRequest): Promise<string | null> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id) return user.id;

    const sessionCookie = req.cookies.get("edworld_session")?.value;
    if (sessionCookie) {
      const sess = validateSession(sessionCookie);
      if (sess.valid && sess.userId) return sess.userId;
    }
    return null;
  } catch {
    return null;
  }
}

function isValidHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { groupId: string } }
) {
  try {
    const groupId = params.groupId;
    const body = await req.json();
    const { submission_repo_url, submission_live_url, submission_notes } = body;

    const authUserId = await getUserId(req);
    if (!authUserId) {
      return NextResponse.json({ success: false, error: "Unauthorized: Active login session required." }, { status: 401 });
    }

    const userId = authUserId;
    const repoUrl = typeof submission_repo_url === "string" ? submission_repo_url.trim() : "";
    const demoUrl = typeof submission_live_url === "string" ? submission_live_url.trim() : "";
    const notes = typeof submission_notes === "string" ? submission_notes.trim().slice(0, 4000) : "";

    if (!repoUrl || !isValidHttpUrl(repoUrl)) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_REPO_URL",
          error: "Please enter a valid repository or artifact URL starting with https:// or http://.",
        },
        { status: 400 }
      );
    }

    if (demoUrl && !isValidHttpUrl(demoUrl)) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_DEMO_URL",
          error: "Your demo link looks invalid. Enter a full https:// URL — your draft has been preserved.",
        },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // 1. Verify group & membership
      const groupRes = await client.query(
        `SELECT * FROM public.edbuild_groups WHERE id = $1::uuid FOR UPDATE;`,
        [groupId]
      );

      if (groupRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ success: false, error: "Team not found." }, { status: 404 });
      }

      const group = groupRes.rows[0];
      const isLeader = group.leader_id === userId;

      const memberRes = await client.query(
        `SELECT role FROM public.edbuild_members WHERE group_id = $1::uuid AND user_id = $2::uuid LIMIT 1;`,
        [groupId, userId]
      );

      if (!isLeader && memberRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { success: false, error: "Only accepted team members can submit this project." },
          { status: 403 }
        );
      }

      const wasAlreadySubmitted = Boolean(group.submitted_at);
      if (group.status === "PENDING_REVIEW" || group.status === "APPROVED") {
        await client.query("ROLLBACK");
        const sameLinks = group.submission_repo_url === repoUrl && (group.submission_live_url || "") === demoUrl;
        return NextResponse.json(
          sameLinks ? { success: true, alreadySubmitted: true } : { error: "The submission is locked during or after review." },
          { status: sameLinks ? 200 : 409 }
        );
      }
      if (!demoUrl || (Array.isArray(group.milestones) && group.milestones.some((milestone: { completed?: boolean }) => !milestone.completed))) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Complete the milestones and add a demo link before submitting." }, { status: 409 });
      }

      // 2. Update group status idempotently (safe to retry / update links without duplicating)
      await client.query(
        `UPDATE public.edbuild_groups 
         SET status = CASE WHEN status = 'APPROVED' THEN 'APPROVED' ELSE 'PENDING_REVIEW' END,
             submission_repo_url = $1,
             submission_live_url = $2,
             submission_notes = $3,
             submitted_at = NOW(),
             updated_at = NOW()
         WHERE id = $4::uuid;`,
        [
          repoUrl,
          demoUrl || null,
          notes || null,
          groupId,
        ]
      );

      await client.query(
        "INSERT INTO public.edbuild_review_history (group_id, event, notes) VALUES ($1::uuid, $2, $3)",
        [groupId, group.status === "REJECTED" ? "resubmitted" : "submitted", notes || null]
      );

      // 3. Only post system message once on initial submission (prevents duplicate messages on retry)
      if (!wasAlreadySubmitted) {
        await client.query(
          `INSERT INTO public.edbuild_messages (
            group_id, sender_id, sender_name, sender_avatar, message_type, content, created_at
          ) VALUES ($1::uuid, $2::uuid, 'EdBuild Bot', null, 'system', $3, NOW());`,
          [
            groupId,
            userId,
            `Project submitted for EdWorld Co. evaluation! Repository and demo links are locked in for review.`,
          ]
        );
      }

      await client.query("COMMIT");

      // 4. Record idempotent team submission analytics (deduped per team)
      await trackEdBuildEvent({
        eventType: "edbuild_team_submitted",
        userId,
        groupId,
        briefId: group.brief_id || null,
        cohortId: group.cohort_id || null,
      });

      return NextResponse.json({
        success: true,
        alreadySubmitted: false,
        message: wasAlreadySubmitted
          ? "Revised project submitted for review."
          : "Project successfully submitted for review!",
      });
    } catch (e: any) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[EdBuildSubmit:POST] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to submit project" },
      { status: 500 }
    );
  }
}
