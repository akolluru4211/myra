"use server";
import { briefs } from "./briefs";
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
function validContact(form:FormData,email:string) {
  const phone=value(form,"phone"),area=value(form,"area");
  return value(form,"participantEmail").toLowerCase()===email.toLowerCase()
    && /^[+()0-9 .-]{7,25}$/.test(phone) && phone.replace(/\D/g,"").length>=7
    && phone.replace(/\D/g,"").length<=15 && area.length>=2 && area.length<=120;
}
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

async function notifyLead(memberId:string) {
  const key=process.env.RESEND_API_KEY?.trim();
  if (!key) return false;
  const {rows:[notice]}=await queryDb(`update public.edthon_members m set joined_notice_attempted_at=now()
    from public.edthon_entries r,auth.users u
    where m.id=$1 and m.entry_id=r.id and r.event_id=$2 and r.user_id=u.id
    and m.verified_at is not null and m.user_id<>r.user_id and r.refunded_at is null
    and u.deleted_at is null and u.email_confirmed_at is not null and m.joined_notice_message_id is null
    and (m.joined_notice_attempted_at is null or m.joined_notice_attempted_at<now()-interval '2 minutes')
    returning m.id,m.full_name,m.email,m.institution,u.email as lead_email,r.team_name,r.registered_at`,[memberId,eventId]);
  if (!notice) return true;
  try {
    const {data,error}=await new Resend(key).emails.send({
      from:edthonSender,replyTo:edthonReply,to:notice.lead_email,
      subject:"EdThon 2027 · A teammate joined your team",
      text:notice.full_name+" has confirmed their details for "+notice.team_name+".\n\nEmail: "+notice.email+
        "\nCollege or organisation: "+notice.institution+"\n\n"+
        (notice.registered_at?"Everyone is verified. Your team is enrolled. You can now upload your PowerPoint or PDF pitch. After admin approval, submit your GitHub repository or Vercel demo, with optional team roles and contribution remarks.":"Your team is waiting for the remaining invitations to be confirmed. Uploads unlock once everyone is verified.")+
        "\n\nView your team: "+eventUrl+"#registration"
    },{idempotencyKey:"edthon-joined-"+notice.id});
    if(error || !data?.id) return false;
    await queryDb("update public.edthon_members set joined_notice_message_id=$1 where id=$2",[data.id,notice.id]);
    return true;
  } catch {return false;}
}

export async function retryJoinNotice(form:FormData) {
  const user=await identity();
  const {rows:[member]}=await queryDb(`select m.id from public.edthon_members m join public.edthon_entries r on r.id=m.entry_id
    where m.id=$1 and r.event_id=$2 and (r.user_id=$3 or m.user_id=$3) and m.user_id<>r.user_id and m.verified_at is not null`,
    [value(form,"member"),eventId,user.id]);
  done(member && await notifyLead(member.id)?"joined":"joinNoticePending");
}

export async function registerTeam(form:FormData) {
  const user=await identity();
  const name=value(form,"name"), school=value(form,"school"), team=value(form,"team");
  const problem=value(form,"problem");
  const phone=value(form,"phone"),area=value(form,"area");
  if (!validContact(form,user.email)) return done("invalidTeam");
  if (!briefs.some(([id])=>id===problem)) return done("invalidTeam");
  const emails=teamEmails(form.getAll("email").map(String).map(v=>v.trim()).filter(Boolean),user.email);
  if (!emails || [name,school,team].some(v=>!v || v.length>100)) return done("invalidTeam");
  try {
    const result=await queryDb(`with entry as (
      insert into public.edthon_entries(event_id,user_id,amount,team_name,problem_id,registered_at,teammates)
      select id,$2,0,$3,$8,case when cardinality($7::text[])=1 then now() end,case when cardinality($7::text[])=1 then ARRAY[]::text[] end from public.edthon_events where id=$1 and team_size=4 and is_visible
        and price_paise=0 and invitee_id is null and now()<registration_deadline
      returning id,event_id,user_id)
      insert into public.edthon_members(entry_id,event_id,email,user_id,full_name,institution,phone,area,verified_at)
      select e.id,e.event_id,a.email,case when a.email=$4 then e.user_id end,
        case when a.email=$4 then $5::text end,case when a.email=$4 then $6::text end,
        case when a.email=$4 then $9::text end,case when a.email=$4 then $10::text end,
        case when a.email=$4 then now() end
      from entry e cross join unnest($7::text[]) as a(email)`,
      [eventId,user.id,team,user.email,name,school,[user.email,...emails],problem,phone,area]);
    if (!result.rowCount) return done("closed");
    if (!emails.length) {
      return done("registered");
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
  const phone=value(form,"phone"),area=value(form,"area");
  if (!validContact(form,user.email)) return done("invalidTeam");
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
      await client.query("update public.edthon_members set user_id=$1,full_name=$2,institution=$3,phone=$5,area=$6,verified_at=now() where id=$4",[user.id,name,school,value(form,"invite"),phone,area]);
      await client.query(`update public.edthon_entries r set registered_at=now(),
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
  if(status==="joined" && !await notifyLead(value(form,"invite"))) status="joinNoticePending";
  done(status);
}

export async function updateContact(form:FormData) {
  const user=await identity();
  const name=value(form,"name"),school=value(form,"school");
  if (!validContact(form,user.email) || [name,school].some(v=>!v || v.length>100)) return done("invalidTeam");
  const result=await queryDb(`update public.edthon_members m set full_name=$3,institution=$4,phone=$5,area=$6
    from public.edthon_entries r where m.entry_id=r.id and m.event_id=$1 and m.user_id=$2
      and m.verified_at is not null and r.refunded_at is null`,[eventId,user.id,name,school,value(form,"phone"),value(form,"area")]);
  done(result.rowCount?"contactSaved":"unavailable");
}
