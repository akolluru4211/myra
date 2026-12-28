import { NextRequest, NextResponse } from "next/server";
import { headers, cookies } from "next/headers";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { hasAdminRole } from "@/lib/auth/admin-role";
import { getDbPool } from "@/lib/db-server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import type { PoolClient } from "pg";

export class FreelanceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function fail(status: number, message: string): never { throw new FreelanceError(status, message); }
export async function identity() {
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  if (!session || !/^[0-9a-f-]{36}$/i.test(session.userId)) fail(401, "Sign in with a verified Edworld account.");
  const host = (headers().get("x-forwarded-host") || headers().get("host") || "").split(":")[0].toLowerCase();
  const adminHost = ["admin.edworld.co.in", "edworld.co.in", "www.edworld.co.in", "admin.localhost", "localhost", "127.0.0.1"].includes(host);
  const { rows } = await getDbPool().query (`select p.role, coalesce((to_jsonb(p)->>'is_suspended')::boolean,false) is_suspended, a.email,to_jsonb(p)->>'age_band' age_band,
    exists(select 1 from public.freelance_admins f where f.user_id=p.id) allowlisted
    from public.profiles p join auth.users a on a.id=p.id
    where p.id=$1 and a.email_confirmed_at is not null and a.deleted_at is null
      and (a.banned_until is null or a.banned_until<=now())`, [session.userId]);
  const profile=rows[0];
  if (!profile || profile.is_suspended) fail(403, "This account cannot access this workspace.");
  return { id: session.userId, email: profile.email || "", minor:['13-15','16-18'].includes(profile.age_band), admin: adminHost && profile.allowlisted && hasAdminRole(profile.role) };
}
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  // Compare with the actual request host, never a client-provided return URL.
  if (!origin) fail(403, "A same-origin request is required.");
  let url: URL;
  try { url = new URL(origin); } catch { fail(403, "Invalid origin."); }
  if (url.host !== req.headers.get("host") || !["http:", "https:"].includes(url.protocol)) fail(403, "Invalid origin.");
}
export function jsonError(error: unknown) {
  if (error instanceof FreelanceError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("[freelance] request failed", error instanceof Error ? error.name : "unknown");
  return NextResponse.json({ error: "The service is temporarily unavailable. Please try again." }, { status: 503 });
}
export function str(value: unknown, label: string, max: number, min = 1) {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) fail(400, `Enter a valid ${label}.`);
  return value.trim();
}
export function uuid(value: unknown) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) fail(400, "Invalid ID.");
  return value;
}
export function integer(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) fail(400, `Invalid ${label}.`);
  return value;
}
export function httpsUrl(value: unknown) {
  if (!value) return null;
  const input = str(value, "portfolio URL", 1000);
  let url: URL; try { url = new URL(input); } catch { fail(400, "Invalid portfolio URL."); }
  if (url.protocol !== "https:" || url.username || url.password) fail(400, "Use an HTTPS portfolio URL.");
  return url.href;
}
export async function transaction<T>(fn: (db: PoolClient) => Promise<T>) {
  const db = await getDbPool().connect();
  try { await db.query("begin"); const result = await fn(db); await db.query("commit"); return result; }
  catch (e) { await db.query("rollback"); throw e; } finally { db.release(); }
}
export async function projectForUpdate(db: PoolClient, id: string) {
  const { rows } = await db.query("select * from public.freelance_projects where id=$1 for update", [id]);
  if (!rows[0]) fail(404, "Project not found.");
  return rows[0];
}
export function participant(p: any, user: {id: string; admin: boolean}) {
  return user.admin || [p.client_id, p.freelancer_id, p.mentor_id].includes(user.id);
}
export function storage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) fail(503, "Private file storage is not configured.");
  return createServiceClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from("freelance-private");
}
