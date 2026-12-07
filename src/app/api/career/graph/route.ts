import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { synthesizePersonalCareerGraph, computeSkillIntelligence } from "@/lib/services/career-intelligence-graph";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();

    const [graph, skills] = await Promise.all([
      synthesizePersonalCareerGraph(authUser.userId, supabase),
      computeSkillIntelligence(authUser.userId, supabase)
    ]);

    return NextResponse.json({
      success: true,
      graph,
      skills
    });
  } catch (err: any) {
    console.error("[Career Graph API Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch career graph" }, { status: 500 });
  }
}
