import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";
import { gateway, confirmEntry } from "@/lib/billing/edthon";
import { liveCheckoutConfigured } from "@/lib/billing/settlement";

export const metadata = { title: "EdThon" };
export const dynamic = "force-dynamic";

const messages = {
  registered: "You're registered.",
  closed: "Registration is closed.",
  pending: "Payment is being verified. Check again before paying.",
  error: "Registration is temporarily unavailable. Please try again.",
};

async function checkout(userId: string, eventId: string) {
  const {rows:[event]} = await queryDb(`select e.title,e.price_paise,
    extract(epoch from (e.event_date + 1)::timestamp at time zone 'Asia/Kolkata')::bigint as deadline
    from public.edthon_events e join public.profiles p on p.id=$1
    where e.id=$2 and e.is_visible and (e.invitee_id is null or e.invitee_id=$1::uuid) and e.event_date >= (now() at time zone 'Asia/Kolkata')::date
    and coalesce((to_jsonb(p)->>'is_suspended')::boolean,false)=false`, [userId,eventId]);
  if (!event) return "closed";
  const amount = event.price_paise;
  if (amount && (!liveCheckoutConfigured() || amount < 100)) return "error";
  const {rows:[entry]} = await queryDb(`insert into public.edthon_entries(event_id,user_id,amount,registered_at)
    values ($1,$2,$3,case when $3::integer=0 then now() end)
    on conflict(event_id,user_id) do update set event_id=excluded.event_id returning *`, [eventId,userId,amount]);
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
  if (event.deadline <= now + 960) return "closed";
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
  const result = await checkout(session.userId,id).catch(() => "error");
  if (/^https:\/\/(?:rzp\.io|rzp\.co|razorpay\.com|rzp\.in)\//i.test(result)) redirect(result);
  redirect("/ed-thon?status=" + (Object.hasOwn(messages,result) ? result : "error"));
}

export default async function EdThonPage({searchParams}: {searchParams:{status?:string;razorpay_payment_link_id?:string}}) {
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  const {rows} = await queryDb(`select e.id,e.title,e.description,e.venue,e.event_date::text,e.price_paise,
    r.id as entry_id,r.link_id,r.amount,r.registered_at,r.refunded_at
    from public.edthon_events e left join public.edthon_entries r on r.event_id=e.id and r.user_id=$1
    where e.is_visible and (e.invitee_id is null or e.invitee_id=$1::uuid) and e.event_date >= (now() at time zone 'Asia/Kolkata')::date order by e.event_date`,[session?.userId ?? null]);
  const returned = rows.find(r => r.link_id && r.link_id === searchParams.razorpay_payment_link_id);
  let status = searchParams.status;
  if (returned && !returned.registered_at) {
    try {
      const link = await gateway().paymentLink.fetch(returned.link_id);
      if (await confirmEntry({...returned,id:returned.entry_id},link)) returned.registered_at = true;
      else status = "pending";
    } catch { status = "pending"; }
  }
  return <section className="mx-auto max-w-3xl">
    <h1 className="text-3xl font-bold">EdThon</h1>
    {status && status !== "registered" && Object.hasOwn(messages,status) &&
      <p role="status" className="my-4">{messages[status as keyof typeof messages]}</p>}
    {!rows.length && <p className="mt-6">No upcoming hackathons.</p>}
    <ul className="mt-6 divide-y divide-amber-900">
      {rows.map(event => <li key={event.id} className="space-y-3 py-5 [overflow-wrap:anywhere]">
        <h2 className="text-xl font-semibold">{event.title}</h2>
        <p><time dateTime={event.event_date}>{event.event_date}</time> · {event.venue} · {event.price_paise ? "₹"+event.price_paise/100+" per student" : "Free"}</p>
        <p className="whitespace-pre-wrap">{event.description}</p>
        {event.refunded_at ? <p>Refunded</p> : event.registered_at ? <p role="status">✓ Registered</p> :
          <form action={register}>
            <input type="hidden" name="event" value={event.id} />
            <button className="min-h-11 rounded-lg bg-amber-300 px-5 py-2 font-semibold text-black">
              {event.link_id ? "Check or resume payment" : event.price_paise ? "Pay ₹"+event.price_paise/100+" with Razorpay" : "Register free"}
            </button>
          </form>}
      </li>)}
    </ul>
  </section>;
}
