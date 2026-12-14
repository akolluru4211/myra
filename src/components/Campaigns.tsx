"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Campaign = {
  id: string; company: string; title: string; description: string;
  url: string; expires_at: string; status: string;
};

export default function Campaigns({review=false, events=false}:{review?:boolean; events?:boolean}) {
  const [items,setItems] = useState<Campaign[]>([]);
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [version,refresh] = useState(0);
  const endpoint = events ? "/api/events" : "/api/edads";
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(endpoint + (review ? "?review=1" : ""), {signal:controller.signal,cache:"no-store"})
      .then(async r => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error || "Unable to load.");
        if (!controller.signal.aborted) setItems(events ? data.events.map((item:Record<string,string>) => ({
          ...item, company:item.organizer, expires_at:item.registration_deadline, url:item.registration_url, status:"Published"
        })) : data.ads);
      }).catch(() => { if (!controller.signal.aborted) setError("Could not load records. Please retry."); })
      .finally(()=> { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  },[endpoint,review,events,version]);

  async function save(data:Record<string,unknown>,form?:HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const res = await fetch(endpoint,{method:form ? "POST" : "PATCH", headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      const body = await res.json();
      if (!res.ok || !body.success) { setError(body.error || "Could not save."); return; }
      form?.reset();
      setNotice(events ? "Event published." : form ? "Submitted for review." : "Campaign updated.");
      refresh(v=>v+1);
    } catch { setError("Could not confirm the change. Reload before retrying."); }
    finally { setBusy(false); }
  }

  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const end = new Date(String(data.end));
    if (!(end.getTime()>Date.now())) { setError("Choose a future deadline."); return; }
    void save(events ? {
      title:data.title, description:data.description, organizer:data.company, mode:data.mode, category:data.category,
      registration_url:data.url, registration_deadline:end.toISOString(), is_free:data.cost==="Free",
      eligibility:data.eligibility, prize_pool:data.prize, featured:data.featured==="on"
    } : {...data,expires:end.toISOString()},form);
  }
  const field = "mt-1 w-full min-w-0 min-h-11 rounded-lg border border-[#644f29] bg-black px-3 py-2 text-base";
  return <section className="mx-auto max-w-4xl space-y-6 px-4 py-6">
    <h1 className="text-3xl font-semibold">{events ? "Publish an event" : review ? "Review sponsored posts" : "EdAds"}</h1>
    {events ? <Link className="underline" href="/events">View student events →</Link> :
      <p>{review ? "Check the business, destination and claims before approval." : "Approved posts appear as sponsored content on Events until the deadline. You can withdraw a post at any time."}</p>}
    {!review && <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label>{events ? "Organizer" : "Business name"}<input required className={field} name="company" maxLength={80}/></label>
      <label>Title<input required className={field} name="title" maxLength={100}/></label>
      <label className="sm:col-span-2">Description<textarea required className={field} name="description" maxLength={400} rows={3}/></label>
      <label>{events ? "Registration link" : "Destination link"}<input required className={field} name="url" type="url" placeholder="https://" maxLength={2048}/></label>
      <label>{events ? "Registration closes" : "Campaign ends"} (local time)<input required className={field} name="end" type="datetime-local"/></label>
      {events && <>
        <label>Category<select className={field} name="category">{["Hackathon","Workshop","Hiring Challenge","Case Competition","Seminar"].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Format<select className={field} name="mode"><option>Online</option><option>In-Person</option><option>Hybrid</option></select></label>
        <label>Admission<select name="cost" className={field}><option>Free</option><option>Paid</option></select></label>
        <label>Eligibility<input name="eligibility" className={field} maxLength={160}/></label>
        <label>Prize (optional)<input name="prize" className={field} maxLength={80}/></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="featured"/> Feature on dashboard</label>
      </>}
      <button disabled={busy} type="submit" className="btn-primary min-h-11 px-4 sm:col-span-2">{busy ? "Saving…" : events ? "Publish event" : "Submit for review"}</button>
    </form>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error} <button className="underline" onClick={()=>refresh(v=>v+1)}>Reload</button></p>}
    <h2 className="text-xl font-semibold">{events ? "Upcoming events" : review ? "Pending and active" : "My campaigns"}</h2>
    {loading ? <p>Loading…</p> : !error && !items.length && <p>No records yet.</p>}
    {items.map(item=>{
      const expired = Date.parse(item.expires_at)<=Date.now();
      return <article key={item.id} className="space-y-2 border-t border-[var(--border)] py-4 break-words">
        <p>{item.company} · {expired ? "Expired" : item.status} {item.expires_at && " · " + new Date(item.expires_at).toLocaleString()}</p>
        <h3 className="text-lg font-semibold">{item.title}</h3>
        <p>{item.description}</p>
        <a className="break-all underline" target="_blank" rel="noopener noreferrer" href={item.url}>{item.url}</a>
        {!events && !expired && ["approved","pending"].includes(item.status) && <div className="flex flex-wrap gap-4">
          {review && item.status==="pending" && <button className="btn-primary min-h-11 px-4" disabled={busy} onClick={()=>save({id:item.id,status:"approved"})}>Approve</button>}
          <button className="min-h-11 underline" disabled={busy} onClick={()=>save({id:item.id,status:review?"declined":"withdrawn"})}>{review ? item.status==="approved" ? "Stop showing" : "Decline" : "Withdraw"}</button>
        </div>}
      </article>;
    })}
  </section>;
}
