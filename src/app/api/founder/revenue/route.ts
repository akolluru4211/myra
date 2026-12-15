import { NextRequest, NextResponse } from "next/server";
import { founderAccess, founderSummary } from "@/lib/billing/founder-summary";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const status = await founderAccess(req.cookies.get("edworld_session")?.value);
    if (status !== 200) {
      return NextResponse.json({ error: status === 401 ? "Unauthorized" : "Forbidden" }, { status });
    }
    const summary = await founderSummary();
    return NextResponse.json({ success: true, revenue: summary }, {headers:{"Cache-Control":"private, no-store"}});
  } catch (err: any) {
    console.error("[Founder Revenue GET Error]:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load founder revenue" },
      { status: 500 }
    );
  }
}

