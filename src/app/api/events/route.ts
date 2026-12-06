import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export interface EventRecord {
  id: string;
  title: string;
  organizer: string;
  category: string;
  mode: string;
  is_free: boolean;
  prize_pool: string;
  banner_style: {
    theme?: string;
    bgGradient?: string;
    badgeColor?: string;
    accentColor?: string;
    headline?: string;
    subHeadline?: string;
    imageUrl?: string;
  };
  description: string;
  eligibility: string;
  registration_deadline: string;
  registration_url: string;
  registration_status: string;
  skills: string[];
  team_size: string;
  featured: boolean;
  display_order: number;
  created_at: string;
  is_saved?: boolean;
}

export async function GET(req: NextRequest) {
  try {
    const supabase = createClient();
    const { searchParams } = req.nextUrl;
    const category = searchParams.get("category")?.trim().toLowerCase();
    const search = searchParams.get("search")?.trim().toLowerCase();
    const includeExpired = searchParams.get("includeExpired") === "true";

    let eventsQuery = supabase.from("events")
      .select("id,title,organizer,category,mode,is_free,prize_pool,banner_style,description,eligibility,registration_deadline,registration_url,registration_status,skills,team_size,featured,display_order,created_at")
      .order("display_order")
      .order("registration_deadline", { nullsFirst: false })
      .order("created_at", { ascending: false });

    if (!includeExpired) {
      eventsQuery = eventsQuery.or(`registration_deadline.is.null,registration_deadline.gte.${new Date().toISOString()}`);
    }

    const [eventsResult, sessionResult] = await Promise.all([eventsQuery, supabase.auth.getUser()]);
    if (eventsResult.error) throw eventsResult.error;
    const userId = sessionResult.data.user?.id;
    const savedResult = userId
      ? await supabase.from("user_saved_events").select("event_id").eq("user_id", userId)
      : null;
    const saved = new Set((savedResult?.data ?? []).map((row) => row.event_id));

    const events = ((eventsResult.data ?? []) as EventRecord[])
      .filter((event) => !category || category === "all" || event.category?.toLowerCase() === category)
      .filter((event) => !search || [event.title, event.organizer, event.description]
        .some((field) => field?.toLowerCase().includes(search)))
      .map((event) => ({ ...event, is_saved: saved.has(event.id) }));

    return NextResponse.json({ success: true, total: events.length, events }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[Events API] Could not load events", error);
    return NextResponse.json({ success: false, error: "Events are temporarily unavailable." }, { status: 503 });
  }
}
