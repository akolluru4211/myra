import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { workspace } from "@/lib/auth/workspace";
import { studentListingAllowed } from "@/lib/jobs/student-listing";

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
    const searchParams = req.nextUrl.searchParams;
    const category = searchParams.get("category");
    const search = searchParams.get("search");
    const session = await resolveVerifiedSession(req.cookies.get("edworld_session")?.value);
    const userId = session?.userId ?? null;
    const includeExpired = searchParams.get("includeExpired") === "true" && await workspace("events");

    let sql = `
      SELECT 
        e.id,
        e.title,
        e.organizer,
        e.category,
        e.mode,
        e.is_free,
        e.prize_pool,
        e.banner_style,
        e.description,
        e.eligibility,
        e.registration_deadline,
        e.registration_url,
        e.registration_status,
        e.skills,
        e.team_size,
        e.featured,
        e.display_order,
        e.created_at,
        ${userId ? `EXISTS(SELECT 1 FROM public.user_saved_events saved WHERE saved.event_id = e.id AND saved.user_id = $1::uuid)` : `false`} AS is_saved
      FROM public.events e
      WHERE e.id::text !~ '^10000000-0000-0000-0000-00000000000[1-6]$'
    `;

    const params: any[] = [];
    if (userId) {
      params.push(userId);
    }

    // Hide expired events by default unless requested (e.g. for management)
    if (!includeExpired) {
      sql += ` AND (e.registration_deadline IS NULL OR e.registration_deadline > NOW())`;
    }

    if (category && category !== "all" && category !== "All") {
      params.push(category);
      sql += ` AND e.category ILIKE $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      sql += ` AND (e.title ILIKE $${params.length} OR e.organizer ILIKE $${params.length} OR e.description ILIKE $${params.length})`;
    }

    // Order by featured priority/order first, then upcoming deadline date, then creation
    sql += ` ORDER BY e.display_order ASC, e.registration_deadline ASC NULLS LAST, e.created_at DESC;`;

    const { rows } = await queryDb<EventRecord>(sql, params);

    const events = rows.filter(e => !!e.registration_url && studentListingAllowed({
      title:e.title,company:e.organizer,description:e.description,externalUrl:e.registration_url
    }));
    let sponsored = null;
    if (session && searchParams.get("placement")==="events") {
      try {
        const ads = await queryDb(`SELECT company,title,description,url FROM public.business_ads
          WHERE status='approved' AND expires_at>now()
            AND EXISTS (SELECT 1 FROM public.profiles p JOIN auth.users a ON a.id=p.id
              WHERE p.id=owner_id AND upper(p.role::text)='EMPLOYER' AND a.deleted_at IS NULL
                AND (a.banned_until IS NULL OR a.banned_until<=now())
                AND coalesce(to_jsonb(p)->>'is_suspended','false') <> 'true'
                AND upper(coalesce(to_jsonb(p)->>'status','ACTIVE')) NOT IN ('SUSPENDED','BANNED','DISABLED')) ORDER BY reviewed_at DESC LIMIT 1`);
        const ad = ads.rows[0];
        if (ad && studentListingAllowed({...ad,externalUrl:ad.url})) sponsored = ad;
      } catch { /* Keep event discovery working when ads are unavailable. */ }
    }
    return NextResponse.json({success:true,total:events.length,events,sponsored},
      {headers:{"Cache-Control":"private, no-store"}});
  } catch (err: any) {
    console.error("[EventsAPI:GET] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve events catalog" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!await workspace("events")) return NextResponse.json({error:"Staff access required."},{status:403});
    const body = await req.json().catch(()=>null);
    const text = (key:string) => typeof body?.[key] === "string" ? body[key].trim() : "";
    const title = text("title"), organizer = text("organizer"), description = text("description");
    const category = text("category"), mode = text("mode"), registration_url = text("registration_url");
    const registration_deadline = text("registration_deadline"), eligibility = text("eligibility"), prize_pool = text("prize_pool");
    const is_free = body?.is_free, featured = body?.featured === true;
    const banner_style = {}, registration_status = "Open", skills:string[] = [], team_size = "", display_order = 0;
    if (!title || !organizer || !description || !registration_url || registration_url.length>2048 ||
        title.length>100 || organizer.length>80 || description.length>400 || eligibility.length>160 || prize_pool.length>80 ||
        !["Hackathon","Workshop","Hiring Challenge","Case Competition","Seminar"].includes(category) ||
        !["Online","In-Person","Hybrid"].includes(mode) || typeof is_free!=="boolean" ||
        !(Date.parse(registration_deadline)>Date.now()) ||
        !studentListingAllowed({title,company:organizer,description,externalUrl:registration_url})) {
      return NextResponse.json({error:"Check event details, future deadline and direct HTTPS registration link."},{status:400});
    }
    const insertSql = `
      INSERT INTO public.events (
        title, organizer, category, mode, is_free, prize_pool, banner_style,
        description, eligibility, registration_deadline, registration_url,
        registration_status, skills, team_size, featured, display_order, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW())
      RETURNING *;
    `;

    const values = [
      title,
      organizer,
      category,
      mode,
      is_free,
      prize_pool,
      JSON.stringify(banner_style),
      description,
      eligibility,
      registration_deadline ? new Date(registration_deadline).toISOString() : null,
      registration_url,
      registration_status,
      skills,
      team_size,
      featured,
      display_order,
    ];

    const { rows } = await queryDb<EventRecord>(insertSql, values);

    return NextResponse.json({
      success: true,
      event: rows[0],
    });
  } catch (err: any) {
    console.error("[EventsAPI:POST] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to create event" },
      { status: 500 }
    );
  }
}
