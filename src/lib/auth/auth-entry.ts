import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolvePostSignInDestination } from "@/lib/auth/redirect-validator";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { createClient } from "@/lib/supabase/server";
import { queryDb } from "@/lib/db-server";

type EntryProfile = {
  role?: string;
  career_stage?: string;
  is_suspended?: boolean;
};

async function lookupEntryProfile(userId: string, useSupabase: boolean): Promise<EntryProfile | null> {
  if (useSupabase) {
    try {
      const { data, error } = await createClient().from("profiles")
        .select("role, career_stage, is_suspended")
        .eq("id", userId).maybeSingle();
      if (!error && data) return data;
      if (error) console.warn("Auth entry Supabase profile lookup failed", error.code);
    } catch {
      console.warn("Auth entry Supabase profile lookup unavailable");
    }
  }

  const { rows } = await queryDb<EntryProfile>(
    `SELECT to_jsonb(p)->>'role' AS role,
            to_jsonb(p)->>'career_stage' AS career_stage,
            to_jsonb(p)->'is_suspended' AS is_suspended
       FROM public.profiles p WHERE p.id::text = $1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function redirectSignedInUser(requestedDestination?: string): Promise<"profile_unavailable" | undefined> {
  const cookieStore = cookies();
  const legacyToken = cookieStore.get("edworld_session")?.value;
  const hasSupabaseSession = cookieStore.getAll().some(({ name }) =>
    /^sb-.+-auth-token(?:\.\d+)?$/.test(name)
  );
  if (!legacyToken && !hasSupabaseSession) return;

  const session = await resolveVerifiedSession(legacyToken);
  if (!session) return;

  let profile: EntryProfile | null;
  try {
    profile = await lookupEntryProfile(session.userId, !session.role);
  } catch {
    console.warn("Auth entry database profile lookup unavailable");
    return "profile_unavailable";
  }
  if (!profile) return "profile_unavailable";
  if (profile.is_suspended) return;

  redirect(resolvePostSignInDestination({
    role: session.role || profile.role,
    careerStage: profile.career_stage,
    requestedDestination,
  }).destination);
}
