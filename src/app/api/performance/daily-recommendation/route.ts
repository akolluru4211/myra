import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { getOrGenerateDailyRecommendation, getDailyAISummary } from "@/lib/services/performance-intelligence";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();
    const user = { id: authUser.userId, user_metadata: {} as Record<string, any> };

    const { data: profile } = await supabase.from("profiles").select("display_name, name, first_name").eq("id", user.id).maybeSingle();
    const userName = profile?.first_name || profile?.display_name || profile?.name || user.user_metadata?.full_name || "there";

    const [recommendation, summary] = await Promise.all([
      getOrGenerateDailyRecommendation(user.id, supabase, userName),
      getDailyAISummary(user.id, supabase)
    ]);

    return NextResponse.json({
      success: true,
      recommendation,
      summary
    });
  } catch (error: any) {
    console.error("GET /api/performance/daily-recommendation error:", error);
    return NextResponse.json({ error: error.message || "Failed to load daily recommendation" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();
    const user = { id: authUser.userId };

    const body = await req.json().catch(() => ({}));
    const { recommendationId, isCompleted } = body;

    if (recommendationId) {
      await supabase
        .from("daily_ai_recommendations")
        .update({
          is_completed: isCompleted ?? true,
          completed_at: isCompleted ? new Date().toISOString() : null,
          updated_at: new Date().toISOString()
        })
        .eq("id", recommendationId)
        .eq("user_id", user.id);
    }

    return NextResponse.json({ success: true, updated: true });
  } catch (error: any) {
    console.error("POST /api/performance/daily-recommendation error:", error);
    return NextResponse.json({ error: error.message || "Failed to update daily recommendation" }, { status: 500 });
  }
}
