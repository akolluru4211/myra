import { briefs, problemLabel } from "./briefs";
import {updateContact,registerTeam,acceptTeam,resendInvites,retryJoinNotice} from "./team-actions";

import Campaign from "./Campaign";
import Share from "./Share";
import { eventId } from "./january";
import Image from "next/image";
import Deck from "./Deck";
import CalendarMenu from "./CalendarMenu";
import RegistrationDialog from "./RegistrationDialog";
import StudentDashboard from "./StudentDashboard";
import { readEdThonProgress } from "@/lib/edthon-dashboard";
import { teammates } from "@/lib/edthon-submission";
import { Trophy, MapPin, Clock, FileText, CheckCircle2, ArrowUpRight } from "lucide-react";
import styles from "./events.module.css";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";
import { gateway, confirmEntry } from "@/lib/billing/edthon";
import { liveCheckoutConfigured } from "@/lib/billing/settlement";

export const metadata = { title: "EdThon" };
export const dynamic = "force-dynamic";

const messages = {
  contactSaved:"Your registration details have been updated.",
  checkout:"Team saved. Complete payment to enroll.",
  invited:"Invitations sent. Each teammate must sign in with the invited email.",
  delivery:"Your team was saved, but some invitations could not be sent. Retry in five minutes.",
  joined:"Your details are verified.",
  joinNoticePending:"Your details are verified. The email to your team lead is pending. You can retry below.",
  contributionError:"Check each team member’s role (up to 100 characters) and remarks (up to 1,000 characters).",
  cooldown:"Retry failed invites after five minutes. Sent invitations can be resent after 24 hours.",
  verify:"Verify your account email first.",
  duplicate:"This account already belongs to a team.",
  invalidTeam:"Enter your full name, college, phone number, area and signed-in email. Add up to three different teammate emails, excluding your own.",
  roster: "Enter three different teammate names, excluding yourself.",
  uploaded: "Slides saved for admin review.",
  submitted: "Project submitted.",
  unavailable: "Submission unavailable. Check your enrollment and deadline.",
  deckError: "Select a valid .ppt, .pptx or .pdf file up to 4 MB.",
  linkError: "Use an HTTPS GitHub repository or a public .vercel.app URL.",
  registered: "You're registered.",
  closed: "Registration is closed.",
  pending: "Payment is being verified. Check again before paying.",
  error: "Registration is temporarily unavailable. Please try again.",
};

async function checkout(userId: string, eventId: string, names: string[] = []) {
  const {rows:[event]} = await queryDb(`select e.title,e.price_paise,e.team_size,
    extract(epoch from coalesce(e.registration_deadline,(e.event_date + 1)::timestamp at time zone 'Asia/Kolkata'))::bigint as deadline
    from public.edthon_events e join public.profiles p on p.id=$1
    where e.id=$2 and e.is_visible and (e.invitee_id is null or e.invitee_id=$1::uuid) and e.event_date >= (now() at time zone 'Asia/Kolkata')::date
    and (e.registration_deadline is null or now()<e.registration_deadline)
    and coalesce((to_jsonb(p)->>'is_suspended')::boolean,false)=false`, [userId,eventId]);
  if (!event) return "closed";
  const roster = event.team_size ? teammates(names,event.team_size) : null;
  if (event.team_size && !roster) return "roster";
  const amount = event.price_paise;
  if (amount && (!liveCheckoutConfigured() || amount < 100)) return "error";
  if (amount && event.deadline <= Math.floor(Date.now()/1000)+960) return "closed";
  const {rows:[entry]} = await queryDb(`insert into public.edthon_entries(event_id,user_id,amount,teammates,registered_at)
    values ($1,$2,$3,$4,case when $3::integer=0 then now() end)
    on conflict(event_id,user_id) do update set event_id=excluded.event_id returning *`, [eventId,userId,amount,roster]);
  if (entry.refunded_at || entry.amount !== amount) return "closed";
  if (entry.registered_at) return "registered";
  const api = gateway().paymentLink;
  if (entry.link_id) {
    const link = await api.fetch(entry.link_id);
    if (link.status === "paid") return await confirmEntry(entry,link) ? "registered" : "pending";
    if (link.status !== "created") return "closed";
    return link.short_url;
  }
  const now = Math.floor(Date.now()/1000);
  // Razorpay rejects empty customer objects. Let the payer enter details at checkout.
  const request = {
    amount, currency:"INR", accept_partial:false, reference_id:entry.id,
    description:"EdThon entry · " + event.title.slice(0,120),
    expire_by: Math.min(Number(event.deadline),now+15551999),
    notes:{edthonEntry:entry.id},
    callback_url:"https://www.edworld.co.in/ed-thon", callback_method:"get"
  } satisfies Omit<Parameters<typeof api.create>[0], "customer">;
  // The SDK types still require customer even for hosted checkout.
  const link = await api.create(request as unknown as Parameters<typeof api.create>[0]).catch(async error => {
    // A timed-out create may already have reserved this unique reference.
    const filter = {reference_id:entry.id, count:1};
    const existing = (await api.all(filter)).payment_links.find(item => item.reference_id === entry.id);
    if (!existing || Number(existing.amount) !== amount || existing.currency !== "INR") throw error;
    return existing;
  });
  await queryDb("update public.edthon_entries set link_id=$1 where id=$2 and link_id is null", [link.id,entry.id]);
  return link.status === "created" ? link.short_url : "pending";
}

async function register(form: FormData) {
  "use server";
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  if (!session) redirect("/login?redirectUrl=%2Fed-thon");
  const id = String(form.get("event"));
  if (!/^[a-f0-9-]{36}$/i.test(id)) redirect("/ed-thon?status=closed");
  if (id.toLowerCase() === eventId) redirect("/ed-thon?status=invalidTeam");
  const result = await checkout(session.userId,id,form.getAll("teammate").map(String)).catch(() => "error");
  if (/^https:\/\/(?:rzp\.io|rzp\.co|razorpay\.com|rzp\.in)\//i.test(result)) redirect(result);
  redirect("/ed-thon?status=" + (Object.hasOwn(messages,result) ? result : "error"));
}

export default async function EdThonPage({searchParams}: {searchParams:{event?:string;status?:string;invite?:string;razorpay_payment_link_id?:string}}) {
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  const single = searchParams.event === "2027";
  const {rows} = await queryDb(`select e.id,e.title,e.description,e.venue,e.poster,e.team_size,e.starts_at,e.ends_at,e.slide_deadline,e.project_deadline,e.announcement,e.announcement_at,
    r.problem_id,r.final_result,r.team_name,r.deck_review,r.teammates,r.team_contributions,r.deck is not null as uploaded,r.project_url,e.event_date::text,e.price_paise,
    e.terms,e.problem_pdf is not null as has_pdf,
    to_char(coalesce(e.registration_deadline,(e.event_date+1)::timestamp at time zone 'Asia/Kolkata' - interval '1 minute') at time zone 'Asia/Kolkata','DD Mon YYYY, HH24:MI') as deadline,
    now() + case when e.price_paise>0 then interval '16 minutes' else interval '0 minutes' end >=
      coalesce(e.registration_deadline,(e.event_date+1)::timestamp at time zone 'Asia/Kolkata') as closed,
    r.id as entry_id,r.link_id,r.amount,r.registered_at,r.refunded_at
    from public.edthon_events e left join public.edthon_entries r on r.event_id=e.id and r.user_id=$1
    where e.is_visible and (e.invitee_id is null or e.invitee_id=$1::uuid)
    and (coalesce(e.ends_at,(e.event_date+1)::timestamp at time zone 'Asia/Kolkata')>now()
      or ($2::uuid is not null and (r.id is not null or exists(select 1 from public.edthon_members enrolled
        where enrolled.event_id=e.id and enrolled.user_id=$1 and enrolled.verified_at is not null))))
    and ($2::uuid is null or e.id=$2) order by e.event_date`,[session?.userId ?? null,single ? eventId : null]);
  const {rows:members} = session && rows.some(e=>e.id===eventId) ? await queryDb(`select m.id,m.email,m.full_name,m.institution,m.phone,m.area,m.verified_at,m.sent_at,m.joined_notice_message_id,m.user_id<>r.user_id as teammate,r.problem_id,r.final_result,r.project_url is not null as submitted,r.team_name,r.user_id=$1 as lead,m.user_id=$1 as self,r.registered_at
    from public.edthon_members m join public.edthon_entries r on r.id=m.entry_id join auth.users u on u.id=$1
    where m.event_id=$2 and r.refunded_at is null and (r.user_id=$1 or m.user_id=$1 or (m.email=lower(u.email) and u.email_confirmed_at is not null))
    order by m.verified_at nulls last,m.email`,[session.userId,eventId]) : {rows:[]};
  const returned = rows.find(r => r.link_id && r.link_id === searchParams.razorpay_payment_link_id);
  if (returned?.id===eventId && !single) redirect("/ed-thon/2027?razorpay_payment_link_id="+encodeURIComponent(returned.link_id)+"#registration");
  let status = searchParams.status;
  if (returned && !returned.registered_at) {
    try {
      const link = await gateway().paymentLink.fetch(returned.link_id);
      if (await confirmEntry({...returned,id:returned.entry_id},link)) returned.registered_at = true;
      else status = "pending";
    } catch { status = "pending"; }
  }
  let publishedRubric=null;
  let progress=null;
  let progressUnavailable=false;
  if (single) {
    const [team, rubric] = await Promise.allSettled([
      session && rows.some(e=>e.id===eventId) ? readEdThonProgress(session.userId,eventId) : Promise.resolve(null),
      queryDb("select version,criteria from public.edthon_rubrics where event_id=$1 and published_at is not null",[eventId]),
    ]);
    if (team.status === "fulfilled") progress=team.value;
    else progressUnavailable=true;
    if (rubric.status === "fulfilled") publishedRubric=rubric.value.rows[0]??null;
  }
  const dateFormat = new Intl.DateTimeFormat("en-IN", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  const timed = new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"});
  return <section className={styles.page+(single?" "+styles.single:"")}>
    {!single && <h1 className="text-3xl font-bold">EdThon hackathons</h1>}
    {!single && status && status !== "registered" && Object.hasOwn(messages,status) &&
      <p role="status" className="my-4">{messages[status as keyof typeof messages]}</p>}
    {!rows.length && <p className="mt-6">No upcoming hackathons.</p>}
    <ul className={styles.grid}>
      {rows.map(event => {
        const lead = event.id===eventId && members.some(m=>m.lead);
        const joined = event.id===eventId && members.find(m=>m.self && !m.lead);
        const outcome = event.final_result || (joined && joined.final_result);
        const fee = event.price_paise ? "₹"+(event.price_paise/100).toLocaleString("en-IN") : "Free";
        return <li key={event.id} className={styles.card}>
          {single && progress && <StudentDashboard entry={progress} startsAt={event.starts_at} endsAt={event.project_deadline ?? event.ends_at} registrationDeadline={event.deadline} eventId={event.id}/>}
          {event.announcement && <aside className="edthon-notice" aria-label="Organiser announcement"><h2>Organiser update</h2><small>{timed.format(new Date(event.announcement_at))} IST</small><p>{event.announcement}</p></aside>}
          {!progress && (event.slide_deadline || event.project_deadline) && <aside className="edthon-notice"><h2>Submission deadlines</h2><p>Slides · {timed.format(new Date(event.slide_deadline ?? event.project_deadline ?? event.ends_at))} IST</p><p>Project · {timed.format(new Date(event.project_deadline ?? event.ends_at))} IST</p></aside>}
          {single && progressUnavailable && <p role="status" className="p-5">Team progress is temporarily unavailable. Your registration and submissions are unchanged.</p>}
          {single ? progress ? <details className={styles.eventOverview}><summary>Event details and problem statements</summary><Campaign rubric={publishedRubric} closed={event.closed} enrolled/></details> : <Campaign rubric={publishedRubric} closed={event.closed} enrolled={!!(lead || joined || event.registered_at)}/> : event.poster ? <a href={event.id===eventId && !single ? "/ed-thon/2027" : event.poster} aria-label={event.id===eventId && !single ? "View EdThon registration" : "Open full event poster"}>
            <Image src={event.id===eventId ? "/edthon-poster.png" : event.poster} alt="EdThon 24-hour hackathon, January 23–24" width={1600} height={1200} unoptimized className="w-full h-auto"/>
          </a> : <div className={styles.banner}>
            <div>
              <strong className={styles.label}>EDTHON</strong>
              <time dateTime={event.event_date}>{dateFormat.format(new Date(event.event_date))}</time>
            </div>
            <Trophy size={62} strokeWidth={1.4} aria-hidden/>
          </div>}
          <div id={single ? "registration" : undefined} className={styles.body}>
            {single && status && Object.hasOwn(messages,status) && status!=="registered" && <p role="status">{messages[status as keyof typeof messages]}</p>}
            {single ? <h2>{progress ? "Registration & submissions" : "Registration"}</h2> : <h2>{event.title}</h2>}
            {single && <a href="/ed-thon" className="underline">All EdThons</a>}

            {event.id===eventId && <Share/>}
            {!progress && event.starts_at && <p>{timed.format(event.starts_at)} – {timed.format(event.ends_at)} IST</p>}
            {!progress && event.team_size && <strong>Teams of up to {event.team_size}</strong>}
            <div className={styles.meta}>
              <span><MapPin size={17} aria-hidden/>{event.venue}</span>
              <b>{fee}{event.price_paise ? event.id===eventId ? " / team" : " / student" : ""}</b>
            </div>
            {!progress && <p className="whitespace-pre-wrap">{event.description}</p>}
            {!progress && <p className={styles.row}><Clock size={17} aria-hidden/>Registration deadline · {event.deadline} IST</p>}
            {event.has_pdf && <a href={"/api/edthon/material?kind=pdf&id="+event.id} target="_blank" rel="noopener noreferrer" className={styles.pdf}>
              <FileText size={18} aria-hidden/>Problem statement (PDF)<ArrowUpRight size={16} aria-hidden/>
            </a>}
            {event.terms && <details>
              <summary>Terms and conditions</summary>
              <p className="whitespace-pre-wrap">{event.terms}</p>
            </details>}
            <div className={styles.actions} style={{scrollMarginTop:"6rem"}}>
              {event.id===eventId && (lead || members.length>0) && <p className="w-full break-words">Problem statement: <strong>{problemLabel(event.problem_id || members[0]?.problem_id)}</strong></p>}
              {event.id===eventId && members.some(m=>m.self && m.verified_at) && <a href="/ed-thon/career" className={styles.action}>My contribution and Career Passport</a>}
              {event.id===eventId && members.filter(m=>m.self && m.verified_at).map(m=><details key={m.id} open={!m.phone || !m.area} className={styles.work}>
                <summary>Update my registration details</summary>
                <form action={updateContact}><Details participant={m}/><button className={styles.action}>Save my details</button></form>
              </details>)}
              {lead && <details id="team-contacts" open={!event.registered_at} className={styles.work}>
                <summary>{progress ? "Team contact details and invitations" : `${event.team_name} · ${members.filter(m=>m.verified_at).length}/${members.length} verified`}</summary>
                {members.map(m=><div key={m.id} className="py-2 break-words"><p>{m.full_name || m.email}{m.institution ? " · "+m.institution : ""} · {m.verified_at ? "Verified" : m.sent_at ? "Invited" : "Not sent"}</p>
                  {m.full_name && <p>{m.email}{m.phone ? " · "+m.phone : ""}{m.area ? " · "+m.area : ""}</p>}
                  {m.teammate && m.verified_at && !m.joined_notice_message_id && <form action={retryJoinNotice}><input type="hidden" name="member" value={m.id}/><button className="underline">Retry team confirmation email</button></form>}
                </div>)}
                {!event.registered_at && !event.closed && <form action={resendInvites}><button className="underline">Resend pending invites</button></form>}
              </details>}
              {event.id===eventId && !lead && !joined && !event.closed && members.filter(m=>!searchParams.invite || m.id===searchParams.invite).map(m=><form className={styles.work} key={m.id} action={acceptTeam}>
                <strong>Join {m.team_name}</strong><p>{m.email}</p><Details/>
                <input type="hidden" name="invite" value={m.id}/>
                <button className={styles.action}>Confirm my details</button>
              </form>)}
              {event.refunded_at ? <p>Refunded</p> : outcome ? <p id="submission" role="status">{outcome==="winner" ? "Congratulations! Your project won EdThon 2027." : (event.project_url || joined?.submitted) ? "Your final project was not selected as a winner. Thank you for participating." : "The presentation round is complete. Your team was not selected for the next round."} Check your registered email for your certificate.</p> : joined ?
                <section id="submission"><p role="status">{joined.team_name} · {joined.registered_at ? "Team enrolled. Your lead submits the project." : "Details verified. Waiting for the full team."}</p>
                  {!joined.joined_notice_message_id && <form action={retryJoinNotice}><input type="hidden" name="member" value={joined.id}/><button className="underline">Retry confirmation email to team lead</button></form>}
                  {joined.registered_at && !progress && <CalendarMenu eventId={event.id}/>}</section>
                : lead && !event.registered_at ? <p>{event.closed ? "Registration closed." : "Waiting for teammates to verify their details."}</p> : event.registered_at ?
                <section aria-label="Enrollment confirmation">
                  <p role="status" className={styles.row}><CheckCircle2 size={19} aria-hidden/>You’re enrolled</p>
                  {!progress && <CalendarMenu eventId={event.id}/>}
                  {event.team_size && <div id="submission" className={styles.work}>
                    {!progress && <p>Team · {["You", ...(event.teammates ?? [])].join(", ")}</p>}
                    <p>Submit by {timed.format(event.ends_at)} IST</p>
                    {event.uploaded && <p role="status">{event.deck_review==="approved" ? "Slides approved" : event.deck_review==="revise" ? "Changes requested. Upload revised slides." : "Slides submitted. Waiting for admin review."}</p>}
                    {event.ends_at && new Date(event.ends_at).getTime()<=Date.now() && <p role="status">The submission window is closed.</p>}
                    {(!event.ends_at || new Date(event.ends_at).getTime()>Date.now()) && event.deck_review!=="approved" && <form action="/api/edthon/submission" method="post" encType="multipart/form-data">
                      <input type="hidden" name="event" value={event.id}/>
                      <strong>1. {event.uploaded ? "Presentation saved" : "Upload your presentation"}</strong>
                      <Deck/>
                      <button className={styles.action}>{event.uploaded ? "Replace slides" : "Upload slides"}</button>
                    </form>}
                    {(!event.ends_at || new Date(event.ends_at).getTime()>Date.now()) && event.uploaded && event.deck_review==="approved" && <form action="/api/edthon/submission" method="post">
                      <input type="hidden" name="event" value={event.id}/>
                      <label>2. GitHub repository or Vercel deployment
                        <input type="url" name="project" required defaultValue={event.project_url ?? ""} placeholder="https://github.com/team/project"/>
                      </label>
                      {members.length>1 && <fieldset className="space-y-4"><legend>Team contributions (optional)</legend>
                        <p>Describe each person’s work so reviewers can understand your team’s contribution.</p>
                        {members.map(m=>{
                          const note=(event.team_contributions as {memberId:string;role:string;remarks:string}[] || []).find(n=>n.memberId===m.id);
                          return <div key={m.id} className="space-y-2 border-t border-amber-900 py-3">
                            <strong>{m.full_name || m.email}</strong><input type="hidden" name="member" value={m.id}/>
                            <label>Project role<input name="projectRole" maxLength={100} defaultValue={note?.role ?? ""} placeholder="For example, design or development"/></label>
                            <label>Contribution remarks<textarea name="contribution" rows={3} maxLength={1000} defaultValue={note?.remarks ?? ""} className="block w-full rounded border border-amber-900 bg-black p-3 text-amber-200"/></label>
                          </div>;
                        })}
                      </fieldset>}
                      <button className={styles.action}>{event.project_url ? "Update link" : "Submit project"}</button>
                      {event.project_url && <p role="status">✓ Project submitted</p>}
                    </form>}
                  </div>}
                </section> : event.closed ? <p>Registration closed.</p> :
                !session && event.team_size ? (event.id===eventId ? <RegistrationDialog><a className={styles.action} href={"/login?redirectUrl="+encodeURIComponent(single ? "/ed-thon/2027"+(searchParams.invite ? "?invite="+encodeURIComponent(searchParams.invite) : "")+"#registration" : "/ed-thon")}>Sign in to register or join with your invited email</a></RegistrationDialog> : <a className={styles.action} href={"/login?redirectUrl="+encodeURIComponent(single ? "/ed-thon/2027"+(searchParams.invite ? "?invite="+encodeURIComponent(searchParams.invite) : "")+"#registration" : "/ed-thon")}>Sign in to register or join with your invited email</a>) :
                event.id===eventId && members.length>0 ? null : event.id===eventId ? <RegistrationDialog>
                  <form action={registerTeam}>
                    <label>Problem statement
                      <select name="problem" required defaultValue="" className="block w-full min-w-0 max-w-full rounded-lg border bg-black p-3 text-amber-200">
                        <option disabled value="">Choose a problem for your team</option>
                        {briefs.map(([id,title])=><option key={id} value={id}>{id} - {title}</option>)}
                      </select>
                    </label>
                    <label>Team name<input name="team" required maxLength={100}/></label>
                    <Details/>
                    <p>Registration is free. Register alone or add up to three teammates. We’ll email each teammate a private invitation to confirm their details.</p>
                    {[1,2,3].map(i=><label key={i}>Teammate {i} email (optional)<input name="email" type="email" autoComplete="off" maxLength={254}/></label>)}
                    <button className={styles.action}>Register and send invitations</button>
                  </form>
                </RegistrationDialog> :
                <form action={register} className={styles.work}>
                  {event.team_size && <fieldset>
                    <legend>You’re the lead. Add your teammates.</legend>
                    {Array.from({length:event.team_size-1},(_,i)=><label key={i}>Teammate {i+1}
                      <input name="teammate" autoComplete="off" required maxLength={80} placeholder="Full name"/>
                    </label>)}
                  </fieldset>}
                  {event.price_paise>0 && <p>Start checkout at least 16 minutes before the deadline.</p>}
                  <input type="hidden" name="event" value={event.id} />
                  <button className={styles.action}>
                    {event.link_id ? "Check or resume payment" : event.price_paise ? "Pay "+fee+" with Razorpay" : event.team_size ? "Register team for free" : "Register free"}
                  </button>
                </form>}
            </div>
          </div>
        </li>;
      })}
    </ul>
  </section>;
}

function Details({participant}:{participant?:{email?:string;full_name?:string;institution?:string;phone?:string;area?:string}} = {}) {
  return <>
    <label>Email address (same as your signed-in account)<input name="participantEmail" defaultValue={participant?.email ?? ""} type="email" required maxLength={254} autoComplete="email"/></label>
    <label>Phone number<input name="phone" defaultValue={participant?.phone ?? ""} type="tel" required minLength={7} maxLength={25} autoComplete="tel"/></label>
    <label>Area / city<input name="area" defaultValue={participant?.area ?? ""} required minLength={2} maxLength={120} autoComplete="address-level2"/></label>
    <label>Full name<input name="name" defaultValue={participant?.full_name ?? ""} required maxLength={100} autoComplete="name"/></label>
    <label>College name<input name="school" defaultValue={participant?.institution ?? ""} required maxLength={100} autoComplete="organization"/></label>
  </>;
}
