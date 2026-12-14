import { NextRequest, NextResponse } from "next/server";
import { workspace } from "@/lib/auth/workspace";
import { queryDb } from "@/lib/db-server";

export interface PlatformUserRecord {
  id: string;
  name: string;
  email: string;
  username?: string;
  role: string;
  career_stage?: string;
  college?: string;
  degree?: string;
  target_role?: string;
  headline?: string;
  status: "ACTIVE" | "SUSPENDED";
  created_at: string;
  updated_at?: string;
}

export async function GET(req: NextRequest) {
  try {
    if (!await workspace("staff")) return NextResponse.json({error:"Staff only"}, {status:403});
    const term = req.nextUrl.searchParams.get("query")?.trim().slice(0,120) || "";
    const {rows} = await queryDb(`SELECT p.id, coalesce(nullif(p.name,''),to_jsonb(p)->>'username','Student') AS name,
        to_jsonb(p)->>'username' AS username, 'STUDENT' AS role, '' AS email, p.institution AS college, p.career_stage,
        to_jsonb(p)->>'target_role' AS target_role, to_jsonb(p)->>'degree' AS degree,
        to_jsonb(p)->>'headline' AS headline, p.created_at,
        CASE WHEN a.banned_until > now() OR to_jsonb(p)->>'is_suspended'='true' THEN 'SUSPENDED' ELSE 'ACTIVE' END AS status
      FROM public.profiles p JOIN auth.users a ON a.id=p.id
      WHERE a.deleted_at IS NULL AND upper(coalesce(p.role::text,'CLIENT')) IN ('CLIENT','STUDENT')
        AND NOT coalesce(p.is_admin,false)
        AND strpos(lower(concat_ws(' ',p.name,to_jsonb(p)->>'username',p.institution,to_jsonb(p)->>'target_role')), lower($1))>0
      ORDER BY p.created_at DESC NULLS LAST, p.id LIMIT 100`, [term]);
    return NextResponse.json({success:true,users:rows,totalCount:rows.length},{headers:{"Cache-Control":"private, no-store"}});
  } catch {
    return NextResponse.json({error:"Student directory unavailable."},{status:503});
  }
}
