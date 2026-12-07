import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { calculateUserPerformanceOverview } from "@/lib/services/performance-intelligence";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();
    const user = { id: authUser.userId };

    const body = await req.json().catch(() => ({}));
    const { eventType, source, title, metricsPayload, evidenceText } = body;

    if (!eventType || !title) {
      return NextResponse.json({ error: "eventType and title are required" }, { status: 400 });
    }

    await supabase.from("performance_events").insert({
      user_id: user.id,
      event_type: eventType,
      source: source || "SYSTEM",
      title: title,
      metrics_payload: metricsPayload || {},
      evidence_text: evidenceText || null
    });

    calculateUserPerformanceOverview(user.id, supabase).catch(console.error);

    return NextResponse.json({ success: true, recorded: true });
  } catch (error: any) {
    console.error("POST /api/performance/event error:", error);
    return NextResponse.json({ error: error.message || "Failed to record event" }, { status: 500 });
  }
}
