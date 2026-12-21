"use server";
import { edthonSender, edthonReply } from "@/lib/edthon-mail";


import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Resend } from "resend";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { getDbPool, queryDb } from "@/lib/db-server";
import { eventId, eventUrl } from "./january";
import { teamEmails } from "@/lib/edthon-submission";

const done = (status:string):never=>redirect("/ed-thon/2027?status="+status+"#registration");
const value = (form:FormData,key:string)=>String(form.get(key)??"").trim();
async function identity() {
  const session=await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  if (!session) redirect("/login?redirectUrl=%2Fed-thon%2F2027");
  const {rows:[account]}=await queryDb(`select u.id,lower(u.email) as email from auth.users u
    join public.profiles p on p.id=u.id where u.id=$1 and u.email_confirmed_at is not null
    and u.deleted_at is null and coalesce(to_jsonb(p)->>'is_suspended','false')='false'`,[session.userId]);
  if (!account?.email) return done("verify");
  return account;
}

async function deliver(lead:string) {
  const {rows}=await queryDb(`update public.edthon_members m set attempted_at=now()
    from public.edthon_entries r join public.edthon_events e on e.id=r.event_id
    where m.entry_id=r.id and r.user_id=$1 and e.id=$2 and e.is_visible and now()<e.registration_deadline
    and r.refunded_at is null and m.verified_at is null
    and (m.attempted_at is null or m.attempted_at < now()-interval '5 minutes')
    and (m.sent_at is null or m.sent_at < now()-interval '24 hours')
    returning m.id,m.email`,[lead,eventId]);
  if (!rows.length) return "cooldown";
  const key=process.env.RESEND_API_KEY?.trim();
  if (!key) return "delivery";
  const resend=new Resend(key);
  const results=await Promise.allSettled(rows.map(async (m, index)=>{
    if (index) await new Promise(resolve => setTimeout(resolve, 650 * index));
    const {data,error}=await resend.emails.send({
      from:edthonSender,to:m.email,replyTo:edthonReply,
      subject:"Complete your EdThon 2027 team registration",
      text:"You have a team invitation for EdThon 2027, January 23–24. Sign in with this email and complete your details before January 23 at 6 PM IST.\n\n"+eventUrl+"?invite="+encodeURIComponent(m.id)+"\n\nIf you were not expecting this invitation, ignore this email."
    });
    if (error || !data?.id) throw new Error("Send failed");
    await queryDb("update public.edthon_members set sent_at=now() where id=$1",[m.id]);
  }));
  return results.every(r=>r.status==="fulfilled") ? "invited" : "delivery";
}

export async function resendInvites() {
  const user=await identity();
  done(await deliver(user.id));
}

export async function registerTeam(form:FormData) {
  const user=await identity();
  const name=value(form,"name"), school=value(form,"school"), team=value(form,"team");
  const emails=teamEmails(form.getAll("email").map(String).map(v=>v.trim()).filter(Boolean),user.email);
  if (!emails || [name,school,team].some(v=>!v || v.length>100)) return done("invalidTeam");
  try {
    const result=await queryDb(`with entry as (
      insert into public.edthon_entries(event_id,user_id,amount,team_name,registered_at,teammates)
      select id,$2,price_paise,$3,case when price_paise=0 and cardinality($7::text[])=1 then now() end,case when cardinality($7::text[])=1 then ARRAY[]::text[] end from public.edthon_events where id=$1 and team_size=4 and is_visible
        and (price_paise=0 or now()+interval '16 minutes'<registration_deadline) and invitee_id is null and now()<registration_deadline
      returning id,event_id,user_id)
      insert into public.edthon_members(entry_id,event_id,email,user_id,full_name,institution,verified_at)
      select e.id,e.event_id,a.email,case when a.email=$4 then e.user_id end,
        case when a.email=$4 then $5::text end,case when a.email=$4 then $6::text end,
        case when a.email=$4 then now() end
      from entry e cross join unnest($7::text[]) as a(email) returning entry_id`,
      [eventId,user.id,team,user.email,name,school,[user.email,...emails]]);
    if (!result.rowCount) return done("closed");
    if (!emails.length) {
      const {rows:[saved]}=await queryDb("select amount from public.edthon_entries where id=$1",[result.rows[0].entry_id]);
      return done(saved.amount ? "checkout" : "registered");
    }
  } catch (err:any) {
    if (err?.code==="23505") return done("duplicate");
    if (err?.digest?.startsWith("NEXT_REDIRECT")) throw err;
    return done("error");
  }
  done(await deliver(user.id));
}

export async function acceptTeam(form:FormData) {
  const user=await identity();
  const name=value(form,"name"),school=value(form,"school");
  if ([name,school].some(v=>!v || v.length>100)) return done("invalidTeam");
  const client=await getDbPool().connect();
  let status="unavailable";
  try {
    await client.query("begin");
    const {rows:[entry]}=await client.query(`select r.id from public.edthon_entries r join public.edthon_members m on m.entry_id=r.id
      join public.edthon_events e on e.id=r.event_id where m.id=$1 and m.email=$2 and m.verified_at is null
      and e.id=$3 and e.is_visible and now()<e.registration_deadline and r.refunded_at is null for update of r,m`,
      [value(form,"invite"),user.email,eventId]);
    if (entry) {
      await client.query("update public.edthon_members set user_id=$1,full_name=$2,institution=$3,verified_at=now() where id=$4",[user.id,name,school,value(form,"invite")]);
      await client.query(`update public.edthon_entries r set registered_at=case when amount=0 then now() end,
        teammates=(select coalesce(array_agg(full_name order by id),ARRAY[]::text[]) from public.edthon_members where entry_id=r.id and user_id<>r.user_id)
        where r.id=$1 and (select count(*) from public.edthon_members where entry_id=r.id) between 1 and 4
        and (select count(*) from public.edthon_members where entry_id=r.id and verified_at is not null)=(select count(*) from public.edthon_members where entry_id=r.id)`,[entry.id]);
      status="joined";
    }
    await client.query("commit");
  } catch(err:any) {
    await client.query("rollback");
    status=err.code==="23505"?"duplicate":"error";
  } finally {client.release();}
  done(status);
}
