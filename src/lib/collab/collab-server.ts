import { NextRequest } from "next/server";
import { queryDb } from "@/lib/db-server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PROJECT_CATEGORIES = [
  "Software",
  "AI & ML",
  "Startup Idea",
  "Research Paper",
  "Hackathon",
  "Academic",
  "Open Source",
  "Hardware & IoT",
] as const;

export const PROJECT_STAGES = [
  "Idea",
  "Planning",
  "Team Formation",
  "Development",
  "Testing",
  "Prototype",
  "Launch",
] as const;

export const SQUAD_PURPOSES = [
  "Hackathons",
  "Startups",
  "Academic Projects",
  "Research Papers",
  "Coding Competitions",
  "Open-Source Contributions",
  "Study Groups",
] as const;

export function isValidUuid(val: unknown): val is string {
  return typeof val === "string" && UUID_REGEX.test(val.trim());
}

export function sanitizeText(val: unknown, maxLen = 2000): string {
  if (typeof val !== "string") return "";
  return val.replace(/<[^>]*>/g, "").trim().slice(0, maxLen);
}

export function sanitizeStringArray(val: unknown, maxItems = 20, maxLen = 60): string[] {
  if (Array.isArray(val)) {
    return Array.from(
      new Set(
        val
          .map((item) => sanitizeText(item, maxLen))
          .filter(Boolean)
      )
    ).slice(0, maxItems);
  }
  if (typeof val === "string") {
    return Array.from(
      new Set(
        val
          .split(",")
          .map((item) => sanitizeText(item, maxLen))
          .filter(Boolean)
      )
    ).slice(0, maxItems);
  }
  return [];
}

export function sanitizeHttpsUrl(val: unknown): string | null {
  if (typeof val !== "string" || !val.trim()) return null;
  const trimmed = val.trim().slice(0, 1024);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export async function requireCollabAuth(req: NextRequest) {
  const auth = await resolveAuthenticatedUser(req);
  if (!auth?.userId || !isValidUuid(auth.userId)) return null;
  return auth;
}

export async function getProjectRole(projectId: string, userId: string): Promise<"owner" | "admin" | "member" | null> {
  if (!isValidUuid(projectId) || !isValidUuid(userId)) return null;
  const { rows } = await queryDb<{ role: "owner" | "admin" | "member" }>(
    `SELECT role FROM public.project_members WHERE project_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
    [projectId, userId]
  );
  if (rows[0]?.role) return rows[0].role;

  // Also check if user is owner of edbuild_projects directly
  const { rows: projRows } = await queryDb<{ owner_id: string; squad_id: string | null }>(
    `SELECT owner_id, squad_id FROM public.edbuild_projects WHERE id = $1::uuid LIMIT 1`,
    [projectId]
  );
  if (projRows[0]?.owner_id === userId) return "owner";

  // Also check linked squad membership
  if (projRows[0]?.squad_id) {
    const { rows: squadRows } = await queryDb<{ role: "owner" | "admin" | "member" }>(
      `SELECT role FROM public.squad_members WHERE squad_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [projRows[0].squad_id, userId]
    );
    if (squadRows[0]?.role) return squadRows[0].role;
  }

  return null;
}

export async function getSquadRole(squadId: string, userId: string): Promise<"owner" | "admin" | "member" | null> {
  if (!isValidUuid(squadId) || !isValidUuid(userId)) return null;
  const { rows } = await queryDb<{ role: "owner" | "admin" | "member" }>(
    `SELECT role FROM public.squad_members WHERE squad_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
    [squadId, userId]
  );
  if (rows[0]?.role) return rows[0].role;

  const { rows: squadRows } = await queryDb<{ owner_id: string }>(
    `SELECT owner_id FROM public.squads WHERE id = $1::uuid LIMIT 1`,
    [squadId]
  );
  if (squadRows[0]?.owner_id === userId) return "owner";
  return null;
}

export async function recomputeProjectProgress(projectId: string): Promise<number> {
  if (!isValidUuid(projectId)) return 0;
  const { rows } = await queryDb<{
    total_tasks: number;
    done_tasks: number;
    total_milestones: number;
    done_milestones: number;
  }>(
    `SELECT
      (SELECT count(*)::int FROM public.project_tasks WHERE project_id = $1::uuid) AS total_tasks,
      (SELECT count(*)::int FROM public.project_tasks WHERE project_id = $1::uuid AND status = 'completed') AS done_tasks,
      (SELECT count(*)::int FROM public.project_milestones WHERE project_id = $1::uuid) AS total_milestones,
      (SELECT count(*)::int FROM public.project_milestones WHERE project_id = $1::uuid AND completed = true) AS done_milestones`,
    [projectId]
  );

  const stats = rows[0];
  if (!stats) return 0;
  const totalItems = stats.total_tasks + stats.total_milestones;
  const doneItems = stats.done_tasks + stats.done_milestones;
  const pct = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;

  await queryDb(
    `UPDATE public.edbuild_projects SET progress_pct = $1, updated_at = NOW() WHERE id = $2::uuid`,
    [pct, projectId]
  );
  return pct;
}

export async function emitCollabNotification(params: {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  dedupeKey?: string;
}) {
  if (!isValidUuid(params.userId)) return;
  try {
    await queryDb(
      `INSERT INTO public.user_notifications (user_id, type, title, message, link, dedupe_key)
       VALUES ($1::uuid, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [
        params.userId,
        params.type,
        sanitizeText(params.title, 200),
        sanitizeText(params.message, 500),
        params.link || "/dashboard",
        params.dedupeKey || null,
      ]
    );
  } catch (err) {
    console.warn("[Collab Notification Note]:", err);
  }
}

export async function logCollabActivity(
  entityType: "project" | "squad",
  entityId: string,
  actorId: string,
  action: string,
  metadata: Record<string, any> = {}
) {
  if (!isValidUuid(entityId) || !isValidUuid(actorId)) return;
  try {
    await queryDb(
      `INSERT INTO public.collab_activity_logs (entity_type, entity_id, actor_id, action, metadata)
       VALUES ($1, $2::uuid, $3::uuid, $4, $5::jsonb)`,
      [entityType, entityId, actorId, action, JSON.stringify(metadata)]
    );
  } catch (err) {
    console.warn("[Collab Activity Log Note]:", err);
  }
}
