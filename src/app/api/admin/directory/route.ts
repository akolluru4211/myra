import { directoryFilter } from "@/lib/directory-filter";
import { download } from "../export";
import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { workspace } from "@/lib/auth/workspace";

export const dynamic = "force-dynamic";

async function directoryAdmin(req: NextRequest) {
  const actor = await workspace("admin");
  if (!actor) return null;
  const { rows } = await queryDb("SELECT id,name,role FROM public.profiles WHERE id=$1",[actor.id]);
  return rows[0];
}

export async function GET(req: NextRequest) {
  try {
    if (!await directoryAdmin(req)) {
      return NextResponse.json({ success: false, error: "Administrator access required." }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim().slice(0, 160) || "";
    const college = searchParams.get("college")?.trim().slice(0, 160) || "all";
    const role = searchParams.get("role") || "all";
    const status = searchParams.get("status") || "all";
    const page = Number(searchParams.get("page") ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > 100000 ||
      !["all", "STUDENT", "ADMIN", "AMBASSADOR", "EMPLOYER", "EMPLOYEE"].includes(role) ||
      !["all", "active", "suspended"].includes(status)) {
      return NextResponse.json({ success: false, error: "Invalid directory filters." }, { status: 400 });
    }
    const format = searchParams.get("format");
    if (format && !["csv","xml"].includes(format)) return new Response(null,{status:400});
    const pageSize = 50;
    const { rows } = await queryDb(`
      WITH registrations AS (
        SELECT COALESCE(au.id, u.id, p.id) AS id, p.id IS NOT NULL AS has_profile,
          COALESCE(p.name, u.name, au.raw_user_meta_data->>'full_name', 'Learner') AS name,
          COALESCE(au.email, u.email, p.email, '') AS email,
          COALESCE(p.institution, '') AS college,
          COALESCE(p.grade_level, u.grade, '') AS degree_year,
          COALESCE(p.career_stage, u.career_stage, '') AS career_stage,
          COALESCE(p.primary_goal, '') AS primary_goal,
          CASE WHEN p.is_admin = true OR u.is_admin = true OR p.role IN ('ADMIN','SUPER_ADMIN','FOUNDER') THEN 'ADMIN'
            WHEN p.role = 'AMBASSADOR' THEN 'AMBASSADOR'
            WHEN p.role IN ('CLIENT','STUDENT') OR p.role IS NULL THEN 'STUDENT'
            ELSE p.role END AS role,
          COALESCE(au.banned_until > now(), false) AS is_suspended,
          COALESCE(au.created_at, u.created_at, p.created_at) AS created_at
        FROM public.users u FULL JOIN public.profiles p ON p.id = u.id
        FULL JOIN auth.users au ON au.id = COALESCE(u.id, p.id)
        WHERE ${directoryFilter}
      )
      SELECT * FROM registrations
      WHERE ($1 = '' OR strpos(lower(name), lower($1)) > 0 OR strpos(lower(email), lower($1)) > 0 OR strpos(lower(college), lower($1)) > 0)
        AND ($2 = 'all' OR strpos(lower(college), lower($2)) > 0)
        AND ($3 = 'all' OR role = $3)
        AND ($4 = 'all' OR is_suspended = ($4 = 'suspended'))
      ORDER BY created_at DESC NULLS LAST, id DESC LIMIT $5 OFFSET $6`,
      [search, college, role, status, format ? null : pageSize + 1, format ? 0 : (page - 1) * pageSize]);
    if (format) return download(format,"edworld-users",["id","name","email","college","role","is_suspended","created_at"],rows);
    return NextResponse.json({ success: true, users: rows.slice(0, pageSize), hasMore: rows.length > pageSize },
      { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ success: false, error: "Unable to load the registration directory." }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await directoryAdmin(req);
    if (!actor) {
      return NextResponse.json({ success: false, error: "Unauthorized: Staff clearance required." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { targetUserId, fieldsToUpdate, reason, notifyStudent = true } = body;

    if (!targetUserId || !fieldsToUpdate || typeof fieldsToUpdate !== "object") {
      return NextResponse.json({ success: false, error: "targetUserId and proposed fieldsToUpdate object are required." }, { status: 400 });
    }

    if (!reason || !reason.trim()) {
      return NextResponse.json({ success: false, error: "A clear administrative audit reason is required for student profile corrections." }, { status: 400 });
    }

    // Security Gate: Prevent non-admins from updating sensitive fields
    const allowedCorrectionFields = ["name", "institution", "grade_level", "career_stage", "primary_goal"];
    const sensitiveRestrictedFields = ["role", "email", "is_admin", "is_suspended", "verified_marks"];

    const attemptedKeys = Object.keys(fieldsToUpdate);
    for (const key of attemptedKeys) {
      if (sensitiveRestrictedFields.includes(key) && actor.role !== "ADMIN" && actor.role !== "SUPER_ADMIN") {
        return NextResponse.json({
          success: false,
          error: `Permission Denied: Only platform administrators can modify protected credentials or roles ('${key}').`,
        }, { status: 403 });
      }
      if (!allowedCorrectionFields.includes(key) && !sensitiveRestrictedFields.includes(key)) {
        return NextResponse.json({ success: false, error: `Invalid profile field: '${key}'` }, { status: 400 });
      }
    }

    // Fetch existing values for audit history
    const { rows: currentRows } = await queryDb(
      `SELECT name, institution, grade_level, career_stage, primary_goal FROM public.profiles WHERE id = $1 LIMIT 1`,
      [targetUserId]
    );
    if (!currentRows[0]) return NextResponse.json({ success: false, error: "This account has not created a profile yet." }, { status: 404 });
    const previousValues = currentRows[0];

    // Perform updates
    for (const key of attemptedKeys) {
      if (allowedCorrectionFields.includes(key)) {
        await queryDb(
          `UPDATE public.profiles SET ${key} = $1, updated_at = NOW() WHERE id = $2`,
          [fieldsToUpdate[key], targetUserId]
        );
      }
    }

    // Record immutable audit history
    await queryDb(
      `INSERT INTO public.staff_audit_history (
        item_type, item_id, action, reviewer_id, reviewer_name, reason,
        previous_values, new_values, applicant_message
      ) VALUES ($1, $2, 'correct_profile', $3, $4, $5, $6, $7, $8)`,
      [
        "profile_correction",
        targetUserId,
        actor.id,
        actor.name,
        reason,
        JSON.stringify(previousValues),
        JSON.stringify(fieldsToUpdate),
        notifyStudent ? `Your student profile details were updated by staff (${reason}). If you notice an error, contact academic support.` : null,
      ]
    );

    return NextResponse.json({
      success: true,
      message: "Student profile corrected and recorded to audit trail successfully.",
      previousValues,
      newValues: fieldsToUpdate,
    });
  } catch (err: any) {
    console.error("[Staff Profile Correction Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to correct student profile" }, { status: 500 });
  }
}
