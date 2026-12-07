import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { computeMultidimensionalReadiness, computeCareerGapAnalysis } from "@/lib/services/career-intelligence-graph";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();

    const { searchParams } = new URL(req.url);
    const targetRole = searchParams.get("role") || "Full Stack Software Engineer";

    const [readiness, gapAnalysis] = await Promise.all([
      computeMultidimensionalReadiness(authUser.userId, targetRole, supabase),
      computeCareerGapAnalysis(authUser.userId, targetRole, supabase)
    ]);

    return NextResponse.json({
      success: true,
      readiness,
      gapAnalysis
    });
  } catch (err: any) {
    console.error("[Career Readiness API Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch career readiness" }, { status: 500 });
  }
}
