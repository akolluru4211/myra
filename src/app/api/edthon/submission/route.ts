import { eventId } from "@/app/ed-thon/january";
import { cookies } from "next/headers";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";
import { hasAdminRole } from "@/lib/auth/admin-role";
import { projectLink, deckType, projectContributions } from "@/lib/edthon-submission";

export const dynamic = "force-dynamic";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const session = () => resolveVerifiedSession(cookies().get("edworld_session")?.value);

export async function GET(req: Request) {
  const user = await session();
  const id = new URL(req.url).searchParams.get("entry") || "";
  if (!user || !uuid.test(id)) return new Response(null,{status:403});
  const {rows:[profile]} = await queryDb("select role,to_jsonb(p)->'is_suspended' as suspended from public.profiles p where id=$1",[user.userId]);
  if (!hasAdminRole(profile?.role) || profile.suspended) return new Response(null,{status:403});
  const {rows:[row]} = await queryDb("select deck,deck_type from public.edthon_entries where id=$1 and registered_at is not null and refunded_at is null",[id]);
  if (!row?.deck) return new Response(null,{status:404});
  return new Response(new Uint8Array(row.deck),{headers:{
    "X-Content-Type-Options":"nosniff","Content-Type":"application/octet-stream","Cache-Control":"private, no-store",
    "Content-Disposition":'attachment; filename="edthon-'+id+'.'+(row.deck_type==="ppt"?"ppt":row.deck_type==="pdf"?"pdf":"pptx")+'"'
  }});
}

export async function POST(req: Request) {
  const user = await session();
  if (!user || req.headers.get("origin") !== new URL(req.url).origin) return new Response(null,{status:403});
  let january=false;
  const back = (status:string)=>Response.redirect(new URL((january?"/ed-thon/2027":"/ed-thon")+"?status="+status+(january?"#registration":""),req.url),303);
  if (Number(req.headers.get("content-length"))>4250000) return back("deckError");
  try {
    const form = await req.formData();
    const id = String(form.get("event"));
    january=id===eventId;
    if (!uuid.test(id)) return back("error");
    const scope = ` from public.edthon_events e join public.profiles p on p.id=$2
      where e.id=$1 and e.is_visible and e.team_size is not null and now()<e.ends_at
      and (e.invitee_id is null or e.invitee_id=$2)
      and coalesce((to_jsonb(p)->>'is_suspended')::boolean,false)=false
      and r.final_result is null and r.event_id=e.id and r.user_id=$2 and r.registered_at is not null and r.refunded_at is null
      and cardinality(r.teammates) between 0 and e.team_size-1 and (r.team_name is null or ((select count(*) from public.edthon_members m where m.entry_id=r.id) between 1 and e.team_size and (select count(*) from public.edthon_members m where m.entry_id=r.id and m.verified_at is not null)=(select count(*) from public.edthon_members m where m.entry_id=r.id)))`;
    if (form.has("deck")) {
      const file = form.get("deck");
      if (!file || typeof file==="string" || file.size>4194304) return back("deckError");
      const bytes = Buffer.from(await file.arrayBuffer());
      const type = deckType(file.name,bytes);
      if (!type) return back("deckError");
      const result = await queryDb("update public.edthon_entries r set deck=$3,deck_type=$4,deck_filename=$5,deck_received_at=now(),deck_version=deck_version+1,deck_review='pending',reviewed_at=null,reviewer_id=null"+scope+" and now()<coalesce(e.slide_deadline,e.project_deadline,e.ends_at) and r.deck_review is distinct from 'approved'",[id,user.userId,bytes,type,file.name.slice(-240)]);
      return back(result.rowCount ? "uploaded" : "unavailable");
    }
    const url = projectLink(String(form.get("project")));
    if (!url) return back("linkError");
    const {rows:roster}=await queryDb(`select m.id from public.edthon_members m join public.edthon_entries r on r.id=m.entry_id
      where r.event_id=$1 and r.user_id=$2 and m.verified_at is not null`,[id,user.userId]);
    const notes=projectContributions(form.getAll("member").map(String),form.getAll("projectRole").map(String),
      form.getAll("contribution").map(String),roster.map(m=>m.id));
    if(!notes) return back("contributionError");
    const result = await queryDb("update public.edthon_entries r set project_url=$3,team_contributions=$4::jsonb,submitted_at=now(),project_version=project_version+1,mentor_notes=null"+scope+" and now()<coalesce(e.project_deadline,e.ends_at) and r.deck is not null and r.deck_review='approved'",[id,user.userId,url,JSON.stringify(notes)]);
    return back(result.rowCount ? "submitted" : "unavailable");
  } catch { return back("error"); }
}
