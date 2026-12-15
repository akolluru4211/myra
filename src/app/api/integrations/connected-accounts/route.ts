import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { accountFields, getIntegrationSession, type AccountProvider } from "@/lib/services/connected-accounts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { userId } = await getIntegrationSession(req);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: User ID required" }, { status: 401 });
    }

    const { rows: data } = await queryDb(
      `SELECT * FROM public.connected_accounts WHERE user_id = $1`,
      [userId]
    );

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

    const activity = await queryDb(`select to_char(last_practiced_at at time zone 'UTC','YYYY-MM-DD') as day,count(*)::int as count
      from public.dsa_progress where user_id=$1 and questions_answered > 0 and last_practiced_at between now()-interval '365 days' and now() group by 1`, [userId]).catch(()=>null);
    return NextResponse.json({
      edworldActivity:activity ? Object.fromEntries(activity.rows.map(row=>[row.day,row.count])) : null,
      success: true,
      accounts: normalizedAccounts
    });
  } catch (err: any) {
    console.error("[Connected Accounts GET Error]:", err);
    return NextResponse.json({ error: "Failed to load connected accounts" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { userId } = await getIntegrationSession(req);
  if (!userId) return NextResponse.json({ error: "Sign in to disconnect a profile." }, { status: 401 });
  const provider = req.nextUrl.searchParams.get("provider")?.toUpperCase();
  if (!provider || !Object.prototype.hasOwnProperty.call(accountFields, provider)) {
    return NextResponse.json({ error: "Choose a supported provider." }, { status: 400 });
  }

  const field = accountFields[provider as AccountProvider];
  try {
    await queryDb(
      `DELETE FROM public.connected_accounts WHERE user_id = $1 AND UPPER(provider) = $2`,
      [userId, provider]
    );
    await queryDb(
      `UPDATE public.profiles SET ${field} = NULL, updated_at = NOW() WHERE id = $1::uuid`,
      [userId]
    );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[Connected Accounts DELETE Error]:", err);
    return NextResponse.json({ error: "Couldn’t disconnect this profile." }, { status: 503 });
  }
}
