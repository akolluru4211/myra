import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { hasAdminRole } from "@/lib/auth/admin-role";
import { queryDb } from "@/lib/db-server";
import AdminShell from "./AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  if (!session) redirect("/auth/admin-login");

  const { rows } = await queryDb<{ role: string | null; suspended: boolean | null }>(
    `SELECT to_jsonb(p)->>'role' AS role, to_jsonb(p)->'is_suspended' AS suspended
       FROM public.profiles p WHERE p.id::text = $1`,
    [session.userId]
  );
  const profile = rows[0];
  if (!hasAdminRole(profile?.role) || profile?.suspended) redirect("/dashboard");

  return <AdminShell>{children}</AdminShell>;
}
