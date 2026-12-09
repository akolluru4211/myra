import { NextRequest, NextResponse } from "next/server";
import { resolveServerSessionUserId } from "@/lib/auth/server-session";
import { queryDb } from "@/lib/db-server";
import { broadcastArtwork, type StudentBroadcast } from "@/lib/student-broadcasts";

export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function viewer(req: NextRequest) {
  const id = await resolveServerSessionUserId(req);
  if (!id) return null;
  const { rows } = await queryDb<{ role: string | null; is_admin: boolean }>(
    "SELECT role, is_admin FROM public.profiles WHERE id::text = $1", [id],
  );
  const profile = rows[0];
  if (!profile) return null;
  const role = profile.role?.toUpperCase() ?? "CLIENT";
  const admin = profile.is_admin || ["ADMIN", "SUPER_ADMIN", "FOUNDER"].includes(role);
  return { id, admin, student: !admin };
}

export async function GET(req: NextRequest) {
  try {
    const account = await viewer(req);
    if (!account) return json({ error: "Unauthorized" }, 401);
    const adminView = req.nextUrl.searchParams.get("view") === "admin";
    if (adminView && !account.admin) return json({ error: "Access denied." }, 403);

    const { rows } = adminView
      ? await queryDb<StudentBroadcast>(`SELECT id, title, message, artwork, popup, created_at
        FROM public.student_broadcasts ORDER BY created_at DESC, id DESC LIMIT 50`)
      : await queryDb<StudentBroadcast>(`SELECT b.id, b.title, b.message, b.artwork,
          (b.popup AND b.created_at > now() - interval '24 hours') AS popup,
          b.created_at, (r.broadcast_id IS NOT NULL) AS read
        FROM public.student_broadcasts b LEFT JOIN public.student_broadcast_reads r
          ON r.broadcast_id = b.id AND r.student_id = $1
        ORDER BY b.created_at DESC, b.id DESC LIMIT 50`, [account!.id]);
    return json({ notifications: rows });
  } catch (err: any) {
    if (err?.code === "42P01") {
      return json({ notifications: [] });
    }
    return json({ error: "Notifications are temporarily unavailable." }, 503);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site" ||
      req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ error: "Send a same-site JSON request." }, 415);
    }
    const account = await viewer(req);
    if (!account) return json({ error: "Sign in to continue." }, 401);
    const body = await req.json().catch(() => null);

    if (body?.action === "read") {
      if (!account.student) return json({ error: "Student access required." }, 403);
      const ids: unknown = body.ids;
      if (!Array.isArray(ids) || ids.length < 1 || ids.length > 50 ||
        ids.some(id => typeof id !== "string" || !uuid.test(id))) {
        return json({ error: "Invalid notification selection." }, 400);
      }
      await queryDb(`INSERT INTO public.student_broadcast_reads (student_id, broadcast_id)
        SELECT $1, id FROM public.student_broadcasts WHERE id = ANY($2::uuid[])
        ON CONFLICT DO NOTHING`, [account.id, ids]);
      return json({ ok: true });
    }

    if (!account.admin) return json({ error: "Administrator access required." }, 403);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (body?.action !== "send" || typeof body.id !== "string" || !uuid.test(body.id) ||
      !title || title.length > 100 || !message || message.length > 600 ||
      typeof body.popup !== "boolean" || typeof body.artwork !== "string" ||
      !Object.prototype.hasOwnProperty.call(broadcastArtwork, body.artwork)) {
      return json({ error: "Enter a title and message and select valid notification options." }, 400);
    }

    const values = [body.id, account.id, title, message, body.artwork, body.popup];
    const { rowCount } = await queryDb(`INSERT INTO public.student_broadcasts
      (id, sender_id, title, message, artwork, popup) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (id) DO NOTHING`, values);
    if (!rowCount) {
      const { rows } = await queryDb(`SELECT id FROM public.student_broadcasts
        WHERE id = $1 AND sender_id = $2 AND title = $3 AND message = $4 AND artwork = $5 AND popup = $6`, values);
      if (!rows.length) return json({ error: "This announcement already exists. Start a new draft." }, 409);
    }
    return json({ ok: true }, 201);
  } catch {
    return json({ error: "Could not save the notification. Please try again." }, 503);
  }
}
