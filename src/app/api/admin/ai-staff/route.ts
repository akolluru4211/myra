import { NextRequest, NextResponse } from "next/server";
import { completeStaffAssignment } from "@/lib/ai/staff-completion";
import { staffRoles, type StaffRun } from "@/lib/ai/staff-roles";
import { resolveServerSessionUserId } from "@/lib/auth/server-session";
import { rateLimit } from "@/lib/rate-limiter";
import { queryDb } from "@/lib/db-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function adminId(req: NextRequest) {
  const id = await resolveServerSessionUserId(req);
  if (!id) return null;
  const { rows } = await queryDb<{ role: string | null; is_admin: boolean }>(
    "SELECT role, is_admin FROM public.profiles WHERE id::text = $1", [id]
  );
  const profile = rows[0];
  return profile && (profile.is_admin || ["ADMIN", "SUPER_ADMIN", "FOUNDER"].includes(profile.role || "")) ? id : null;
}

const errorResponse = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function GET(req: NextRequest) {
  try {
    if (!(await adminId(req))) return errorResponse("Administrator access required.", 403);
    const { rows } = await queryDb<StaffRun>(
      `SELECT id, role_id, brief,
              CASE WHEN status = 'running' AND created_at < now() - interval '5 minutes'
                   THEN 'failed' ELSE status END AS status,
              output, model, created_at, finished_at, published_at, published_text
         FROM public.ai_staff_runs ORDER BY created_at DESC LIMIT 50`
    );
    return NextResponse.json({ runs: rows }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return errorResponse("Could not load staff activity. Check the database setup.", 503);
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await adminId(req);
    if (!userId) return errorResponse("Administrator access required.", 403);
    if (req.headers.get("sec-fetch-site") === "cross-site" ||
      !req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return errorResponse("Submit staff actions from the EdWorld admin workspace.", 415);
    }
    const body = await req.json().catch(() => null);
    if (body?.action === "publish") {
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || !text || text.length > 4000) {
        return errorResponse("Select a draft and enter up to 4,000 characters to publish.", 400);
      }
      const { rowCount } = await queryDb(
        `UPDATE public.ai_staff_runs
            SET status = 'published', published_text = $2, published_at = now()
          WHERE id::text = $1 AND role_id = 'social' AND status = 'review'`, [body.id, text]
      );
      if (!rowCount) return errorResponse("This social draft is no longer available for publishing.", 409);
      return NextResponse.json({ success: true });
    }
    if (body?.action !== "assign") return errorResponse("Invalid staff action.", 400);
    const role = staffRoles.find(item => item.id === body.role);
    const brief = typeof body.brief === "string" ? body.brief.trim() : "";
    if (!role || !brief || brief.length > 4000) return errorResponse("Choose a role and enter a brief up to 4,000 characters.", 400);

    if (!rateLimit(`staff_run_${userId}`, { limit: 10, windowMs: 60_000 }).allowed) {
      return errorResponse("Too many assignments. Try again in a minute.", 429);
    }
    const { rows } = await queryDb<{ id: string }>(
      `INSERT INTO public.ai_staff_runs (requested_by, role_id, brief, status)
       VALUES ($1, $2, $3, 'running') RETURNING id`, [userId, role.id, brief]
    );
    const id = rows[0].id;
    try {
      const result = await completeStaffAssignment({
        systemPrompt: `You are EdWorld Co.'s AI ${role.name}. ${role.brief} Produce a draft for human review. Use only facts provided; flag missing inputs and never invent company metrics, commitments, eligibility, or completed actions. You have no access to accounts, repositories, personal records, or tools. Do not ask for personal records, credentials, or signing keys.`,
        prompt: brief,
        maxTokens: 1200,
        temperature: 0.35,
      }, req.headers.get("x-vercel-oidc-token"));
      const output = result.text.trim();
      if (!output || /deterministic|microservice/i.test(result.model)) throw new Error("Staff model unavailable");
      await queryDb(
        `UPDATE public.ai_staff_runs SET status = 'review', output = $2, model = $3, finished_at = now()
          WHERE id = $1`, [id, output, result.model]
      );
      return NextResponse.json({ success: true, id }, { status: 201 });
    } catch {
      await queryDb("UPDATE public.ai_staff_runs SET status = 'failed', finished_at = now() WHERE id = $1", [id]);
      return errorResponse("The AI provider could not complete this assignment. The failed run is saved in Activity.", 502);
    }
  } catch {
    return errorResponse("Staff workspace is unavailable. Check the database setup.", 503);
  }
}
