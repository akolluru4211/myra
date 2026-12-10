import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { trackEdBuildEvent } from "@/lib/analytics/edbuild-analytics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    const { searchParams } = new URL(req.url);
    const requestedUserId = searchParams.get("userId");
    const visibility = searchParams.get("visibility");
    const targetUserId = authUser?.userId || requestedUserId;

    if (!targetUserId) {
      return NextResponse.json({ error: "User ID required" }, { status: 400 });
    }
    if (!authUser && visibility !== "public") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (authUser && requestedUserId && requestedUserId !== authUser.userId && visibility !== "public" && !authUser.isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const userId = targetUserId;

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      const params: any[] = [userId];
      let whereClause = `WHERE user_id = $1::uuid`;
      if (visibility) {
        params.push(visibility);
        whereClause += ` AND visibility = $2`;
      }

      const res = await client.query(
        `SELECT * FROM public.career_evidence ${whereClause} ORDER BY created_at DESC LIMIT 100;`,
        params
      );

      return NextResponse.json({ evidence: res.rows || [] });
    } finally {
      client.release();
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to fetch career evidence" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const {
      type,
      title,
      description,
      date,
      evidence_url,
      demo_url,
      skills,
      visibility,
      edbuild_group_id,
      individual_contribution,
    } = body;
    const userId = authUser.userId;

    if (!userId || !type || !title) {
      return NextResponse.json({ error: "userId, type, and title are required" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      // If linked to an EdBuild team project, pull verified reviewer feedback from the server (never trust client-supplied review fields)
      let resolvedReviewerFeedback: string | null = null;
      let resolvedReviewChecks: any = null;
      let resolvedDemoUrl: string | null = demo_url || null;
      let resolvedEvidenceUrl: string | null = evidence_url || null;
      let resolvedBriefId: string | null = null;
      let resolvedCohortId: string | null = null;

      if (edbuild_group_id) {
        const groupRes = await client.query(
          `SELECT g.id, g.brief_id, g.cohort_id, g.submission_repo_url, g.submission_live_url, g.reviewer_feedback, g.review_checks,
                  m.individual_contribution as member_contribution
           FROM public.edbuild_groups g
           JOIN public.edbuild_members m ON m.group_id = g.id AND m.user_id = $2::uuid
           WHERE g.id = $1::uuid AND g.submitted_at IS NOT NULL LIMIT 1;`,
          [edbuild_group_id, userId]
        );

        if (!groupRes.rows.length) return NextResponse.json({ error: "A submitted project and team membership are required." }, { status: 403 });
        if (groupRes.rows.length > 0) {
          const g = groupRes.rows[0];
          resolvedReviewerFeedback = g.reviewer_feedback || null;
          resolvedReviewChecks = g.review_checks || null;
          resolvedDemoUrl = g.submission_live_url || null;
          resolvedEvidenceUrl = g.submission_repo_url || null;
          resolvedBriefId = g.brief_id || null;
          resolvedCohortId = g.cohort_id || null;
        }
      }

      const finalContribution =
        typeof individual_contribution === "string" && individual_contribution.trim()
          ? individual_contribution.trim()
          : null;

      if (edbuild_group_id && !finalContribution) return NextResponse.json({ error: "Describe your individual contribution." }, { status: 400 });

      // Default visibility is strictly "private"
      const finalVisibility =
        visibility === "portfolio" || visibility === "resume" ? visibility : "private";

      const skillsArr = Array.isArray(skills) ? skills : [];

      let item: any;
      let updatedExisting = false;

      if (edbuild_group_id) {
        // Idempotent upsert: prevents duplicate evidence records on retry / double-click
        const existingRes = await client.query(
          `SELECT id FROM public.career_evidence WHERE user_id = $1::uuid AND edbuild_group_id = $2::uuid LIMIT 1;`,
          [userId, edbuild_group_id]
        );

        if (existingRes.rows.length > 0) {
          updatedExisting = true;
          const upd = await client.query(
            `UPDATE public.career_evidence
             SET title = $1,
                 description = $2,
                 date = $3,
                 evidence_url = $4,
                 demo_url = $5,
                 skills = $6::text[],
                 individual_contribution = COALESCE($7, individual_contribution),
                 reviewer_feedback = COALESCE($8, reviewer_feedback),
                 review_checks = COALESCE($9::jsonb, review_checks),
                 is_self_reported = TRUE,
                 updated_at = NOW()
             WHERE id = $10::uuid
             RETURNING *;`,
            [
              title.trim(),
              description || "",
              date || new Date().toISOString().split("T")[0],
              resolvedEvidenceUrl,
              resolvedDemoUrl,
              skillsArr,
              finalContribution,
              resolvedReviewerFeedback,
              resolvedReviewChecks ? JSON.stringify(resolvedReviewChecks) : null,
              existingRes.rows[0].id,
            ]
          );
          item = upd.rows[0];
        } else {
          const ins = await client.query(
            `INSERT INTO public.career_evidence (
              user_id, type, title, description, date, evidence_url, demo_url,
              edbuild_group_id, is_self_reported, individual_contribution,
              reviewer_feedback, review_checks, skills, visibility, created_at, updated_at
            ) VALUES (
              $1::uuid, $2, $3, $4, $5, $6, $7,
              $8::uuid, TRUE, $9,
              $10, $11::jsonb, $12::text[], $13, NOW(), NOW()
            ) ON CONFLICT (user_id, edbuild_group_id) WHERE edbuild_group_id IS NOT NULL
            DO UPDATE SET individual_contribution = EXCLUDED.individual_contribution, updated_at = now()
            RETURNING *;`,
            [
              userId,
              type,
              title.trim(),
              description || "",
              date || new Date().toISOString().split("T")[0],
              resolvedEvidenceUrl,
              resolvedDemoUrl,
              edbuild_group_id,
              finalContribution,
              resolvedReviewerFeedback,
              resolvedReviewChecks ? JSON.stringify(resolvedReviewChecks) : null,
              skillsArr,
              finalVisibility,
            ]
          );
          item = ins.rows[0];
        }

        // Idempotent evidence creation analytics (deduped per student + group)
        await trackEdBuildEvent({
          eventType: "edbuild_evidence_created",
          userId,
          groupId: edbuild_group_id,
          briefId: resolvedBriefId,
          cohortId: resolvedCohortId,
        });
      } else {
        const ins = await client.query(
          `INSERT INTO public.career_evidence (
            user_id, type, title, description, date, evidence_url, demo_url,
            is_self_reported, individual_contribution, skills, visibility, created_at, updated_at
          ) VALUES (
            $1::uuid, $2, $3, $4, $5, $6, $7,
            TRUE, $8, $9::text[], $10, NOW(), NOW()
          ) RETURNING *;`,
          [
            userId,
            type,
            title.trim(),
            description || "",
            date || new Date().toISOString().split("T")[0],
            resolvedEvidenceUrl,
            resolvedDemoUrl,
            finalContribution,
            skillsArr,
            finalVisibility,
          ]
        );
        item = ins.rows[0];
      }

      return NextResponse.json({ success: true, updatedExisting, item });
    } finally {
      client.release();
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create evidence" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, userId, visibility, individual_contribution, description } = body;

    if (!id || !userId) {
      return NextResponse.json({ error: "id and userId are required" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      // Enforce profile visibility & age rules before publishing to public portfolio
      let nextVisibility = visibility;
      if (nextVisibility === "portfolio") {
        const profRes = await client.query(
          `SELECT is_public, age_band FROM public.profiles WHERE id = $1::uuid LIMIT 1;`,
          [userId]
        );
        const prof = profRes.rows[0];
        if (prof && (prof.is_public === false || (prof.age_band && prof.age_band !== "18+"))) {
          return NextResponse.json(
            {
              error: "Your profile is currently private or under 18+. Keep evidence Private/Résumé or enable Public Profile in Profile Settings first.",
            },
            { status: 403 }
          );
        }
      }

      const upd = await client.query(
        `UPDATE public.career_evidence
         SET visibility = COALESCE($1, visibility),
             individual_contribution = COALESCE($2, individual_contribution),
             description = COALESCE($3, description),
             updated_at = NOW()
         WHERE id = $4::uuid AND user_id = $5::uuid
         RETURNING *;`,
        [
          nextVisibility === "private" || nextVisibility === "portfolio" || nextVisibility === "resume"
            ? nextVisibility
            : null,
          typeof individual_contribution === "string" ? individual_contribution.trim() : null,
          typeof description === "string" ? description.trim() : null,
          id,
          userId,
        ]
      );

      if (upd.rows.length === 0) {
        return NextResponse.json({ error: "Evidence record not found." }, { status: 404 });
      }

      return NextResponse.json({ success: true, item: upd.rows[0] });
    } finally {
      client.release();
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update evidence" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const userId = searchParams.get("userId");

    if (!id || !userId) {
      return NextResponse.json({ error: "id and userId required" }, { status: 400 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query(
        `DELETE FROM public.career_evidence WHERE id = $1::uuid AND user_id = $2::uuid;`,
        [id, userId]
      );
      return NextResponse.json({ success: true });
    } finally {
      client.release();
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to delete evidence" }, { status: 500 });
  }
}
