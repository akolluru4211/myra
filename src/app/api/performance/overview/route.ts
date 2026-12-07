import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { calculateUserPerformanceOverview } from "@/lib/services/performance-intelligence";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();

    const overview = await calculateUserPerformanceOverview(authUser.userId, supabase);
    return NextResponse.json({ success: true, overview });
  } catch (error: any) {
    console.error("GET /api/performance/overview error:", error);
    return NextResponse.json({ error: error.message || "Failed to load performance overview" }, { status: 500 });
  }
}
