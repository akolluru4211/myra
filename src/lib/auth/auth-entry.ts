import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolvePostSignInDestination } from "@/lib/auth/redirect-validator";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";

export async function redirectSignedInUser(requestedDestination?: string) {
  const cookieStore = cookies();
  const legacyToken = cookieStore.get("edworld_session")?.value;
  const hasSupabaseSession = cookieStore.getAll().some(({ name }) =>
    /^sb-.+-auth-token(?:\.\d+)?$/.test(name)
  );
  if (!legacyToken && !hasSupabaseSession) return;

  const session = await resolveVerifiedSession(legacyToken);
  if (!session) return;

  const profile = await queryDb<{ role?: string; career_stage?: string; is_suspended?: boolean }>(
    `SELECT to_jsonb(p)->>'role' AS role,
            to_jsonb(p)->>'career_stage' AS career_stage,
            to_jsonb(p)->'is_suspended' AS is_suspended
       FROM public.profiles p WHERE p.id::text = $1`,
    [session.userId]
  ).then(({ rows }) => rows[0]).catch((error: { code?: string }) => {
    console.warn("Auth entry profile lookup failed", error.code ?? "unknown");
    return null;
  });
  if (!profile) return;

  if (profile?.is_suspended) return;

  redirect(resolvePostSignInDestination({
    role: session.role || profile?.role,
    careerStage: profile?.career_stage,
    requestedDestination,
  }).destination);
}

