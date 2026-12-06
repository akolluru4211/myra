import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolvePostSignInDestination } from "@/lib/auth/redirect-validator";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { createClient } from "@/lib/supabase/server";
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

  const profile = await (async () => {
    if (!session.role) {
      const { data, error } = await createClient().from("profiles")
        .select("role, career_stage, is_suspended")
        .eq("id", session.userId).maybeSingle();
      if (error) throw new Error("Unable to verify your profile. Please try again.");
      return data;
    }
    const { rows } = await queryDb(
      "SELECT role, career_stage, is_suspended FROM public.profiles WHERE id::text = $1",
      [session.userId]
    );
    return rows[0];
  })();
  if (profile?.is_suspended) return;

  redirect(resolvePostSignInDestination({
    role: session.role || profile?.role,
    careerStage: profile?.career_stage,
    requestedDestination,
  }).destination);
}

