import { Resend } from "resend";
import { queryDb } from "@/lib/db-server";
import { certificate } from "@/lib/edthon-certificate";
import { edthonSender, edthonReply } from "@/lib/edthon-mail";
import { eventId } from "@/app/ed-thon/january";

export async function recordResult(form:FormData, admin:string) {
  const entry=String(form.get("entry"));
  const action=String(form.get("decision"));
  if (!/^[a-f0-9-]{36}$/i.test(entry) || form.get("event")!==eventId) return "invalid";
  if (action!=="retry") {
    if (!["winner","participation","declineProject"].includes(action) || !form.has("confirm")) return "invalid";
    const result=await queryDb(`update public.edthon_entries r
      set final_result=$1, decided_by=$2, decided_at=now()
      where r.id=$3 and event_id=$4 and deck_version=$5 and final_result is null
      and registered_at is not null and refunded_at is null and deck is not null
      and (select count(*) from public.edthon_members where entry_id=r.id) between 1 and 4
      and (select count(*) from public.edthon_members where entry_id=r.id and verified_at is not null)=(select count(*) from public.edthon_members where entry_id=r.id)
      and (($7::boolean and deck_review='approved' and project_url=$6 and submitted_at is not null)
        or (not $7::boolean and $1='participation' and deck_review is distinct from 'approved' and project_url is null))`,
      [action==="declineProject"?"participation":action,admin,entry,eventId,Number(form.get("version")),form.get("project"),action!=="participation"]);
    if (!result.rowCount) return "stale";
  }
  if (!process.env.RESEND_API_KEY?.trim()) return "partial";
  const resend=new Resend(process.env.RESEND_API_KEY.trim());
  const {rows}=await queryDb(`update public.edthon_members m set certificate_attempted_at=now()
    from public.edthon_entries r, auth.users u where m.entry_id=r.id and r.id=$1 and r.event_id=$2
    and r.refunded_at is null and r.final_result is not null and m.verified_at is not null
    and u.id=m.user_id and u.deleted_at is null and u.email_confirmed_at is not null and lower(u.email)=m.email
    and m.certificate_message_id is null and (m.certificate_attempted_at is null or m.certificate_attempted_at<now()-interval '2 minutes')
    returning m.id,m.full_name,m.email,r.final_result,r.project_url is not null as submitted`,[entry,eventId]);
  for (let i=0; i<rows.length; i++) {
    const m=rows[i];
    try {
      if (i) await new Promise(resolve=>setTimeout(resolve,600));
      const won=m.final_result==="winner";
      const png=await certificate(m.full_name,m.final_result,m.id,m.submitted);
      const {data,error}=await resend.emails.send({
        from:edthonSender,replyTo:edthonReply,to:m.email,
        subject:won?"You won EdThon 2027!":"Your EdThon 2027 participation certificate",
        text:"Hello "+m.full_name+",\n\n"+(won?"Congratulations! Your project was approved as an EdThon 2027 winner. Your winner certificate is attached.":m.submitted?"Thank you for submitting your final project. It was not selected as a winner. Your personal participation certificate is attached.":"Thank you for presenting your idea. Your team was not selected for the next round. Your participation certificate is attached.")+"\n\nEdWorld Co.",
        attachments:[{filename:"EdThon-2027-"+m.final_result+".png",content:png}]
      },{idempotencyKey:"edthon-2027-"+m.id+"-"+m.final_result});
      if (data?.id && !error) await queryDb("update public.edthon_members set certificate_message_id=$1 where id=$2",[data.id,m.id]);
    } catch { /* Pending recipients remain eligible for admin retry. */ }
  }
  const {rows:[result]}=await queryDb("select count(certificate_message_id)::int as sent,count(*)::int as total from public.edthon_members where entry_id=$1 and event_id=$2",[entry,eventId]);
  return result.total>0 && result.sent===result.total ? "sent" : "partial";
}

export async function emailReview(entry:string,version:number) {
  if (!process.env.RESEND_API_KEY?.trim()) return "mailError";
  const {rows}=await queryDb(`select m.id,m.email,r.deck_review from public.edthon_entries r
    join public.edthon_members m on m.entry_id=r.id and m.event_id=r.event_id
    join auth.users u on u.id=m.user_id and lower(u.email)=m.email
    where r.id=$1 and r.event_id=$2 and r.deck_version=$3 and r.final_result is null
    and r.deck_review in ('approved','revise') and r.project_url is null
    and r.registered_at is not null and r.refunded_at is null and m.verified_at is not null
    and u.deleted_at is null and u.email_confirmed_at is not null`,[entry,eventId,version]);
  if (!rows.length) return "stale";
  const resend=new Resend(process.env.RESEND_API_KEY.trim());
  for (const m of rows) {
    const approved=m.deck_review==="approved";
    const action=approved ? "Your presentation was approved. Your team lead can now submit a GitHub repository or Vercel demo." :
      "Please revise your presentation. Your team lead can upload a replacement before the deadline.";
    try {
      const result=await resend.emails.send({
        from:edthonSender,replyTo:edthonReply,to:m.email,
        subject:approved?"EdThon 2027 · Presentation approved":"EdThon 2027 · Changes requested",
        text:action+"\n\nhttps://www.edworld.co.in/ed-thon/2027#registration"
      },{idempotencyKey:"edthon-review-"+m.id+"-"+version+"-"+m.deck_review});
      if(result.error || !result.data?.id) return "mailError";
    } catch {return "mailError";}
    await new Promise(resolve=>setTimeout(resolve,600));
  }
  return "notified";
}
