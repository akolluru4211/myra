import { cookies } from "next/headers";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";
import { calendar, calendarLink, type CalendarProvider } from "@/lib/edthon-calendar";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("id") ?? "";
  const kind = params.get("kind");
  const provider = params.get("provider");
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || !["calendar","pdf"].includes(kind ?? "")) {
    return new Response(null,{status:400});
  }
  if(provider && (kind!=="calendar" || !["google","outlook","office365"].includes(provider))) {
    return new Response(null,{status:400});
  }
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  const {rows:[event]} = await queryDb(`select e.id,e.title,e.venue,e.starts_at,e.ends_at,e.event_date::text,
    case when $3='pdf' then e.problem_pdf end as pdf
    from public.edthon_events e where e.id=$1 and e.is_visible
    and (e.invitee_id is null or e.invitee_id=$2::uuid)
    and coalesce(e.ends_at,(e.event_date+1)::timestamp at time zone 'Asia/Kolkata')>now()
    and ($3='pdf' or exists(select 1 from public.edthon_entries r where r.event_id=e.id
      and (r.user_id=$2 or exists(select 1 from public.edthon_members m where m.entry_id=r.id and m.user_id=$2 and m.verified_at is not null))
      and r.registered_at is not null and r.refunded_at is null))`,
    [id,session?.userId ?? null,kind]);
  const pdf = kind==="pdf";
  if (!event || (pdf && !event.pdf)) return new Response(null,{status:404});
  if(provider) return new Response(null,{status:302,headers:{Location:calendarLink(event,provider as CalendarProvider),"Cache-Control":"private, no-store"}});
  return new Response(pdf ? new Uint8Array(event.pdf) : calendar(event),{headers:{
    "Content-Type": pdf ? "application/pdf" : "text/calendar; charset=utf-8",
    "Content-Disposition": pdf ? 'inline; filename="problem-statement.pdf"' : 'attachment; filename="edthon.ics"',
    "X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store"
  }});
}
