import { NextRequest, NextResponse } from "next/server";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site" || !req.headers.get("content-type")?.startsWith("application/json")) {
      return NextResponse.json({ error: "Send a same-site JSON request." }, { status: 415 });
    }
    const session = await resolveVerifiedSession(req.cookies.get("edworld_session")?.value);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { rows } = await queryDb<{ current_period_end: string }>(`UPDATE public.subscriptions
      SET cancel_at_period_end = true, updated_at = now()
      WHERE user_id = $1 AND status = 'active' AND plan IN ('pro', 'premium') AND current_period_end > now()
      RETURNING current_period_end`, [session.userId]);
    if (!rows[0]) return NextResponse.json({ error: "No active subscription found." }, { status: 404 });
    return NextResponse.json({ success: true, data: {
      effectiveDate: rows[0].current_period_end,
      message: "Paid access continues through your current period. Your plan will expire at the end of that period.",
    } });
  } catch {
    return NextResponse.json({ error: "Unable to update the subscription." }, { status: 503 });
  }
}
