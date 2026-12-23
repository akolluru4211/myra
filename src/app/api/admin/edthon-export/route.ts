import { workspace } from "@/lib/auth/workspace";
import { queryDb } from "@/lib/db-server";
import { problemLabel } from "@/app/ed-thon/briefs";
import { download } from "../export";
import { groupEdthonParticipants } from "@/lib/edthon-export";

export const dynamic = "force-dynamic";

export async function GET(request:Request) {
  if (!await workspace("admin")) return new Response(null,{status:403});
  const params = new URL(request.url).searchParams;
  const event = params.get("event");
  const format = params.get("format");
  if (!event || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(event)
      || (format!=="csv" && format!=="xml")) return new Response(null,{status:400});
  try {
    const {rows} = await queryDb(`select r.id as entry_id,r.team_name,r.problem_id,r.registered_at,
      case when m.id is null or m.user_id=r.user_id then 'Lead' else 'Member' end as role,
      case when m.id is null then p.name else m.full_name end as name,
      coalesce(m.email,u.email) as email,m.institution,m.phone,m.area,
      case when m.id is null then r.registered_at is not null else m.verified_at is not null end as verified,
      r.deck_review,r.project_url,r.final_result,m.certificate_message_id is not null as certificate_accepted
      from public.edthon_entries r join auth.users u on u.id=r.user_id
      left join public.profiles p on p.id=r.user_id
      left join public.edthon_members m on m.entry_id=r.id
      where r.event_id=$1 and (r.registered_at is not null or r.team_name is not null)
      and r.refunded_at is null order by r.team_name,r.id,m.email`,[event]);
    return download(format,"edthon-"+event,[
      "team_number","team_name","entry_id","team_size","verified_members","lead_name","lead_email","problem_id","problem_statement","registered_at","role","name","email",
      "institution","phone","area","verified","deck_review","project_url","final_result","certificate_accepted"
    ],groupEdthonParticipants(rows).map(row=>({...row,problem_statement:problemLabel(typeof row.problem_id === "string" ? row.problem_id : null)})));
  } catch {
    return new Response("Could not export registrations. Please retry.",{status:503});
  }
}
