import { cookies } from "next/headers";
import { resolveVerifiedSession } from "./verified-session";
import { hasAdminRole } from "./admin-role";
import { queryDb } from "@/lib/db-server";

type Area = "hr" | "staff" | "admin" | "business" | "events";
export function permits(role: string, area: Area) {
  if (area === "business") return role === "EMPLOYER";
  if (hasAdminRole(role)) return true;
  if (area === "hr") return role === "HR";
  return area !== "admin" && ["EMPLOYEE", "HR", "STAFF"].includes(role);
}

export async function workspace(area: Area) {
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  if (!session) return null;
  const { rows } = await queryDb<{id:string; role:string}>(`
    SELECT p.id, upper(p.role::text) AS role
    FROM public.profiles p JOIN auth.users a ON a.id = p.id
    WHERE p.id = $1 AND (a.banned_until IS NULL OR a.banned_until <= now())
      AND a.deleted_at IS NULL
      AND coalesce(to_jsonb(p)->>'is_suspended','false') <> 'true'
      AND upper(coalesce(to_jsonb(p)->>'status','ACTIVE')) NOT IN ('SUSPENDED','BANNED','DISABLED')
    LIMIT 1`, [session.userId]);
  const actor = rows[0];
  return actor && permits(actor.role, area) ? actor : null;
}

