import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export default async function EdThonAdminPage({ searchParams }: { searchParams: { status?: string } }) {
  async function publish(form: FormData) {
    "use server";
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) redirect("/login?redirectUrl=%2Fadmin%2Fed-thon");
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const venue = String(form.get("venue") ?? "").trim();
    const date = String(form.get("date") ?? "");
    const price = String(form.get("price") ?? "").trim();
    if (!title || title.length > 160 || !description || description.length > 5000 ||
        !venue || venue.length > 200 || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !/^\d+(?:\.\d{1,2})?$/.test(price) || Number(price) > 100000) {
      redirect("/admin/ed-thon?status=invalid");
    }
    const { error } = await db.from("edthon_events").insert({
      title, description, venue, event_date: date, price_paise: Math.round(Number(price) * 100),
    });
    if (error) redirect("/admin/ed-thon?status=failed");
    revalidatePath("/ed-thon");
    redirect("/admin/ed-thon?status=draft");
  }

  async function setVisibility(form: FormData) {
    "use server";
    const id = String(form.get("id") ?? "");
    const visibility = form.get("visibility");
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
        (visibility !== "show" && visibility !== "hide")) {
      redirect("/admin/ed-thon?status=invalid");
    }
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) redirect("/login?redirectUrl=%2Fadmin%2Fed-thon");
    const { data, error } = await db.from("edthon_events")
      .update({ is_visible: visibility === "show" })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error || !data) redirect("/admin/ed-thon?status=failed");
    revalidatePath("/ed-thon");
    redirect(`/admin/ed-thon?status=${visibility === "show" ? "shown" : "hidden"}`);
  }

  const { data: events, error: listError } = await createClient().from("edthon_events")
    .select("id,title,event_date,is_visible")
    .order("created_at", { ascending: false });
  const status = searchParams.status;
  const field = "mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-black";
  return (
    <section className="max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold">Manage EdThon events</h1>
      <Link href="/ed-thon" className="text-sm font-semibold text-blue-800 hover:underline">View EdThon listings</Link>
      {status && <p role="status">{status === "draft" ? "Draft saved. Select Show when it’s ready for students." : status === "shown" ? "Event is visible to students." : status === "hidden" ? "Event is hidden from students." : status === "invalid" ? "Check the event details and price." : "Could not save. Check admin access and database setup."}</p>}
      <form action={publish} className="space-y-4">
        <label className="block text-sm font-medium">Event title<input name="title" required maxLength={160} className={field} /></label>
        <label className="block text-sm font-medium">Venue or online platform<input name="venue" required maxLength={200} className={field} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">Event date<input name="date" type="date" required className={field} /></label>
          <label className="block text-sm font-medium">Price (₹, enter 0 for free)<input name="price" type="number" min="0" max="100000" step="0.01" required className={field} /></label>
        </div>
        <label className="block text-sm font-medium">Event details<textarea name="description" rows={6} required maxLength={5000} className={field} /></label>
        <button className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800">Save hidden draft</button>
      </form>
      <section aria-label="Saved events" className="space-y-3 border-t border-blue-100 pt-5">
        <h2 className="text-lg font-semibold">Saved events</h2>
        {listError ? <p>Could not load saved events.</p> : !events?.length ? <p>No events yet.</p> :
          <ul className="divide-y divide-blue-100">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-semibold">{event.title}</p><p className="text-sm text-slate-600">{event.event_date} · {event.is_visible ? "Visible" : "Hidden"}</p></div>
                <form action={setVisibility}>
                  <input type="hidden" name="id" value={event.id} />
                  <button name="visibility" value={event.is_visible ? "hide" : "show"} className="rounded-lg border border-blue-200 px-3 py-2 font-semibold text-blue-800 hover:bg-blue-50">
                    {event.is_visible ? "Hide" : "Show"}
                  </button>
                </form>
              </li>
            ))}
          </ul>}
      </section>
    </section>
  );
}
