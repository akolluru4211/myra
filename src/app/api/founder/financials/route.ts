import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/server-role-guard";
import { founderSummary } from "@/lib/billing/founder-summary";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["FOUNDER", "EXECUTIVE", "ADMIN", "SUPER_ADMIN"]);
    if (!check.authorized) {
      return NextResponse.json(
        { error: check.error || "Forbidden: Founder clearance required." },
        { status: check.statusCode || 403 }
      );
    }

    const summary = await founderSummary();
    return NextResponse.json({ success: true, financials: summary }, {headers:{"Cache-Control":"private, no-store"}});
  } catch (err: any) {
    console.error("[Founder Financials GET Error]:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load founder financials" },
      { status: 500 }
    );
  }
}

