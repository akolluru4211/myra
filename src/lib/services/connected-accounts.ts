import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchGitHubProfileData, fetchLeetCodeProfileData, verifyLinkedInProfile } from "./social-integrations";

export const accountFields = { GITHUB: "github_url", LEETCODE: "leetcode_url", LINKEDIN: "linkedin_url" } as const;
export type AccountProvider = keyof typeof accountFields;

export async function getIntegrationSession() {
  const db = createClient();
  const { data } = await db.auth.getUser();
  return { db, userId: data?.user?.id };
}

export async function connectPublicProfile(req: NextRequest, provider: AccountProvider) {
  const { db, userId } = await getIntegrationSession();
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
    const now = new Date().toISOString();
    const { error } = await db.from("connected_accounts").upsert({
      user_id: userId,
      provider,
      provider_username: data.username,
      profile_url: url,
      sync_status: "active",
      synced_data: { [provider.toLowerCase()]: data },
      last_synced_at: now,
      updated_at: now,
    }, { onConflict: "user_id,provider" });
    if (error) throw error;

    const profile = await db.from("profiles").update({ [accountFields[provider]]: url }).eq("id", userId);
    if (profile.error) throw profile.error;
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[Profile integration]", provider, error);
    return NextResponse.json({ error: "Couldn’t save this connection. Try again." }, { status: 503 });
  }
}
