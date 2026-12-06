import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "EdThon" };
export const dynamic = "force-dynamic";

export default async function EdThonPage() {
  const { data, error } = await createClient()
    .from("edthon_events")
    .select("id,title,description,venue,event_date,price_paise")
    .eq("is_visible", true)
    .order("event_date");
  const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
  return (
    <section aria-labelledby="edthon-title">
      <h1 id="edthon-title" className="text-3xl font-bold">EdThon</h1>
      <p className="mt-2 text-slate-600">Hackathons organized by EdWorld Co.</p>
      {error ? <p role="status" className="mt-6">EdThon listings are temporarily unavailable.</p> :
        !data?.length ? <p className="mt-6">No EdThon events have been published yet.</p> :
        <ul className="mt-6 divide-y divide-blue-100 border-t border-blue-100">
          {data.map((event) => (
            <li key={event.id} className="py-5">
              <h2 className="text-xl font-semibold">{event.title}</h2>
              <p className="mt-1 text-sm text-slate-700">
                <time dateTime={event.event_date}>{event.event_date}</time> · {event.venue} · {event.price_paise === 0 ? "Free" : price.format(event.price_paise / 100)}
              </p>
              <p className="mt-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{event.description}</p>
            </li>
          ))}
        </ul>}
    </section>
  );
}
