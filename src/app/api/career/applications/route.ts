import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { rows: applications } = await queryDb(
      `SELECT *
       FROM public.job_applications_pipeline
       WHERE user_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 100`,
      [authUser.userId]
    );

    return NextResponse.json({
      success: true,
      applications: applications || []
    });
  } catch (err: any) {
    console.error("[Applications GET Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch applications" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = { id: authUser.userId };

    const body = await req.json();
    if (body?.action === "trackExternal") {
      const { kind, title, organization, location, url } = body;
      const validKind = kind === "hackathon" || kind === "internship" || kind === "job";
      if (!validKind || typeof title !== "string" || !title.trim() || title.length > 300 ||
          typeof organization !== "string" || !organization.trim() || organization.length > 250 ||
          typeof location !== "string" || location.length > 500 ||
          typeof url !== "string" || url.length > 2048 || !URL.canParse(url)) {
        return NextResponse.json({ error: "Invalid opportunity details" }, { status: 400 });
      }
      const link = new URL(url);
      if (link.protocol !== "https:" || link.username || link.password) {
        return NextResponse.json({ error: "Invalid application link" }, { status: 400 });
      }
      link.hash = "";
      const fingerprint = createHash("sha256").update(user.id).update("\0").update(link.href).digest("hex");
      const id = [
        fingerprint.slice(0, 8), fingerprint.slice(8, 12), "8" + fingerprint.slice(13, 16),
        "8" + fingerprint.slice(17, 20), fingerprint.slice(20, 32),
      ].join("-");
      await queryDb(
        `INSERT INTO public.job_applications_pipeline (
           id, user_id, company_name, job_title, job_location, job_url, source, status, applied_at
         )
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, 'applied', NOW())
         ON CONFLICT (id) DO NOTHING`,
        [id, user.id, organization.trim(), title.trim(), location.trim(), link.href, `external_${kind}`]
      );
      return NextResponse.json({ success: true });
    }
    const {
      companyName,
      jobTitle,
      jobLocation,
      salaryRange,
      jobUrl,
      source = "manual",
      status = "saved",
      notes,
      resumeId,
      nextActionDate,
      nextActionLabel
    } = body;

    if (!companyName || !jobTitle) {
      return NextResponse.json({ error: "Company name and job title are required" }, { status: 400 });
    }

    const { rows } = await queryDb(
      `INSERT INTO public.job_applications_pipeline (
         user_id, company_name, job_title, job_location, salary_range,
         job_url, source, status, applied_at, notes, resume_id,
         next_action_date, next_action_label
       )
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::uuid, $12, $13)
       RETURNING *`,
      [
        user.id,
        companyName.trim(),
        jobTitle.trim(),
        jobLocation?.trim() || null,
        salaryRange?.trim() || null,
        jobUrl?.trim() || null,
        source,
        status,
        status === "applied" ? new Date().toISOString() : null,
        notes?.trim() || null,
        resumeId || null,
        nextActionDate || null,
        nextActionLabel?.trim() || null,
      ]
    );
    const newApp = rows[0];

    // Log application event
    try {
      await queryDb(
        `INSERT INTO public.audit_logs (actor_id, actor_role, action, target_type, target_id, metadata)
         VALUES ($1, 'user', 'career.application_created', 'job_application', $2, $3::jsonb)`,
        [user.id, newApp.id, JSON.stringify({ companyName, jobTitle, status })]
      );
    } catch (e) {
      console.warn("Audit log note:", e);
    }

    return NextResponse.json({
      success: true,
      application: newApp
    });
  } catch (err: any) {
    console.error("[Applications POST Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to create application" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = { id: authUser.userId };

    const body = await req.json();
    const { id, status, notes, interviewPrepNotes, nextActionDate, nextActionLabel } = body;

    if (!id) {
      return NextResponse.json({ error: "Application ID is required" }, { status: 400 });
    }

    const setClauses: string[] = ["updated_at = NOW()"];
    const params: any[] = [id, user.id];

    if (status !== undefined) {
      params.push(status);
      setClauses.push(`status = $${params.length}`);
      if (status === "applied") {
        setClauses.push("applied_at = NOW()");
      }
    }
    if (notes !== undefined) {
      params.push(notes);
      setClauses.push(`notes = $${params.length}`);
    }
    if (interviewPrepNotes !== undefined) {
      params.push(interviewPrepNotes);
      setClauses.push(`interview_prep_notes = $${params.length}`);
    }
    if (nextActionDate !== undefined) {
      params.push(nextActionDate);
      setClauses.push(`next_action_date = $${params.length}`);
    }
    if (nextActionLabel !== undefined) {
      params.push(nextActionLabel);
      setClauses.push(`next_action_label = $${params.length}`);
    }

    const { rows } = await queryDb(
      `UPDATE public.job_applications_pipeline
       SET ${setClauses.join(", ")}
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING *`,
      params
    );
    const updatedApp = rows[0] || null;
    if (!updatedApp) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      application: updatedApp
    });
  } catch (err: any) {
    console.error("[Applications PATCH Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to update application" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = { id: authUser.userId };

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Application ID is required" }, { status: 400 });
    }

    await queryDb(
      `DELETE FROM public.job_applications_pipeline
       WHERE id = $1::uuid AND user_id = $2::uuid`,
      [id, user.id]
    );

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    console.error("[Applications DELETE Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to delete application" }, { status: 500 });
  }
}
