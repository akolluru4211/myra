import { NextRequest, NextResponse } from "next/server";
import { accountFields, getIntegrationSession, type AccountProvider } from "@/lib/services/connected-accounts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { db: supabase, userId } = await getIntegrationSession();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: User ID required" }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("connected_accounts")
      .select("*")
      .eq("user_id", userId);

    if (error) throw error;

    const normalizedAccounts = (data || []).map((a: any) => ({
      id: a.id,
      userId: a.user_id,
      provider: (a.provider || "").toUpperCase(),
      username: a.provider_username || a.username || "",
      profileUrl: a.profile_url || a.profileUrl || "",
      status: a.sync_status || a.status || "CONNECTED",
      syncStatus: a.sync_status || a.syncStatus || "SYNCED",
      lastSyncedAt: a.last_synced_at || a.lastSyncedAt || a.updated_at,
      data: a.synced_data || a.data || {},
      updatedAt: a.updated_at
    }));

    return NextResponse.json({
      success: true,
      accounts: normalizedAccounts
    });
  } catch (err: any) {
    console.error("[Connected Accounts GET Error]:", err);
    return NextResponse.json({ error: "Failed to load connected accounts" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { db, userId } = await getIntegrationSession();
  if (!userId) return NextResponse.json({ error: "Sign in to disconnect a profile." }, { status: 401 });
  const provider = req.nextUrl.searchParams.get("provider")?.toUpperCase();
  if (!provider || !Object.prototype.hasOwnProperty.call(accountFields, provider)) {
    return NextResponse.json({ error: "Choose a supported provider." }, { status: 400 });
  }

  const field = accountFields[provider as AccountProvider];
  const removed = await db.from("connected_accounts").delete().eq("user_id", userId).ilike("provider", provider);
  if (removed.error) return NextResponse.json({ error: "Couldn’t disconnect this profile." }, { status: 503 });
  const updated = await db.from("profiles").update({ [field]: null }).eq("id", userId);
  if (updated.error) return NextResponse.json({ error: "Couldn’t clear your profile link. Try again." }, { status: 503 });
  return NextResponse.json({ success: true });
}
