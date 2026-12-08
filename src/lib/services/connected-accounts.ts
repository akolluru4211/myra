import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { queryDb } from "@/lib/db-server";
import { fetchGitHubProfileData, fetchLeetCodeProfileData, verifyLinkedInProfile } from "./social-integrations";

export const accountFields = { GITHUB: "github_url", LEETCODE: "leetcode_url", LINKEDIN: "linkedin_url" } as const;
export type AccountProvider = keyof typeof accountFields;

export async function getIntegrationSession(req?: NextRequest) {
  if (req) {
    const authUser = await resolveAuthenticatedUser(req);
    if (authUser?.userId) {
      return { userId: authUser.userId };
    }
  }
  try {
    const db = createClient();
    const { data } = await db.auth.getUser();
    return { userId: data?.user?.id || null };
  } catch {
    return { userId: null };
  }
}

export async function connectPublicProfile(req: NextRequest, provider: AccountProvider) {
  const { userId } = await getIntegrationSession(req);
  if (!userId) return NextResponse.json({ error: "Sign in to connect a profile." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const input = provider === "LINKEDIN" ? body?.profileUrl : body?.username;
  if (typeof input !== "string" || !input.trim() || input.length > 250) {
    return NextResponse.json({ error: "Enter a profile URL or username." }, { status: 400 });
  }

  try {
    const result = provider === "GITHUB" ? await fetchGitHubProfileData(input)
      : provider === "LEETCODE" ? await fetchLeetCodeProfileData(input)
      : verifyLinkedInProfile(input);
    if (!result.success || !result.data) {
      return NextResponse.json({ error: result.error || "Profile unavailable." }, { status: 422 });
    }

    const data = result.data;
    const url = provider === "GITHUB" ? `https://github.com/${encodeURIComponent(data.username || "")}`
      : provider === "LEETCODE" ? `https://leetcode.com/u/${encodeURIComponent(data.username || "")}/`
      : `https://www.linkedin.com/in/${encodeURIComponent(data.username || "")}`;
    const syncedPayload = JSON.stringify({ [provider.toLowerCase()]: data });

    await queryDb(
      `INSERT INTO public.connected_accounts (
         user_id, provider, provider_username, profile_url, sync_status, synced_data, last_synced_at, updated_at
       )
       VALUES ($1, $2, $3, $4, 'active', $5::jsonb, NOW(), NOW())
       ON CONFLICT (user_id, provider) DO UPDATE SET
         provider_username = EXCLUDED.provider_username,
         profile_url = EXCLUDED.profile_url,
         sync_status = 'active',
         synced_data = EXCLUDED.synced_data,
         last_synced_at = NOW(),
         updated_at = NOW()`,
      [userId, provider, data.username, url, syncedPayload]
    );

    const field = accountFields[provider];
    await queryDb(
      `UPDATE public.profiles SET ${field} = $1, updated_at = NOW() WHERE id = $2::uuid`,
      [url, userId]
    );

    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Profile integration]", provider, error);
    return NextResponse.json({ error: "Couldn’t save this connection. Try again." }, { status: 503 });
  }
}
