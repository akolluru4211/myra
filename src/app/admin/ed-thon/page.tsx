import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { queryDb } from "@/lib/db-server";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { hasAdminRole } from "@/lib/auth/admin-role";
import Fee from "./Fee";

async function requireAdmin() {
  const session = await resolveVerifiedSession(cookies().get("edworld_session")?.value);
  if (!session) redirect("/auth/admin-login");
  const {rows:[profile]} = await queryDb("select role,to_jsonb(p)->'is_suspended' as suspended from public.profiles p where id=$1", [session.userId]);
  if (!hasAdminRole(profile?.role) || profile.suspended) redirect("/dashboard");
}

export default async function EdThonAdminPage({ searchParams }: { searchParams: { status?: string } }) {
  async function publish(form: FormData) {
    "use server";
    await requireAdmin();
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const venue = String(form.get("venue") ?? "").trim();
    const date = String(form.get("date") ?? "");
    const entry = form.get("entry");
    const price = entry === "Free" ? "0" : String(form.get("price") ?? "").trim();
    if ((entry !== "Free" && entry !== "Paid") || (entry === "Paid" && Number(price) < 1) || !title || title.length > 160 || !description || description.length > 5000 ||
        !venue || venue.length > 200 || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !/^\d+(?:\.\d{1,2})?$/.test(price) || Number(price) > 100000) {
      redirect("/admin/ed-thon?status=invalid");
    }
    try {
      await queryDb("insert into public.edthon_events(title,description,venue,event_date,price_paise) values ($1,$2,$3,$4,$5)",
        [title,description,venue,date,Math.round(Number(price)*100)]);
    } catch { redirect("/admin/ed-thon?status=failed"); }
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
    await requireAdmin();
    const result = await queryDb("update public.edthon_events set is_visible=$1 where id=$2", [visibility === "show", id]);
    if (!result.rowCount) redirect("/admin/ed-thon?status=failed");
    revalidatePath("/ed-thon");
    redirect(`/admin/ed-thon?status=${visibility === "show" ? "shown" : "hidden"}`);
  }

  await requireAdmin();
  const {rows: events} = await queryDb(`select e.*, (select count(*) from public.edthon_entries r where r.event_id=e.id
    and registered_at is not null and refunded_at is null) as entrants from public.edthon_events e order by created_at desc`);
  const status = searchParams.status;
  const field = "mt-1 block w-full rounded-lg border border-amber-800 bg-black px-3 py-2 text-amber-200";
  return (
    <section className="max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold">Manage EdThon events</h1>
      <Link href="/ed-thon" className="text-sm font-semibold text-amber-300 hover:underline">View EdThon listings</Link>
      {status && <p role="status">{status === "draft" ? "Draft saved. Select Show when it’s ready for students." : status === "shown" ? "Event is visible to students." : status === "hidden" ? "Event is hidden from students." : status === "invalid" ? "Check the event details and price." : "Could not save. Check admin access and database setup."}</p>}
      <form action={publish} className="space-y-4">
        <label className="block text-sm font-medium">Event title<input name="title" required maxLength={160} className={field} /></label>
        <label className="block text-sm font-medium">Venue or online platform<input name="venue" required maxLength={200} className={field} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">Event date<input name="date" type="date" required className={field} /></label>
          <Fee />
        </div>
        <label className="block text-sm font-medium">Event details<textarea name="description" rows={6} required maxLength={5000} className={field} /></label>
        <button className="rounded-lg bg-amber-300 px-4 py-2 font-semibold text-black hover:bg-amber-200">Save hidden draft</button>
      </form>
      <section aria-label="Saved events" className="space-y-3 border-t border-amber-900 pt-5">
        <h2 className="text-lg font-semibold">Saved events</h2>
        {!events?.length ? <p>No events yet.</p> :
          <ul className="divide-y divide-amber-900">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-semibold">{event.title}</p><p className="text-sm text-amber-200">{String(event.event_date).slice(0,15)} · {event.price_paise ? "Paid · ₹" + event.price_paise/100 : "Free"} · {event.entrants} registered · {event.is_visible ? "Visible" : "Hidden"}</p></div>
                <form action={setVisibility}>
                  <input type="hidden" name="id" value={event.id} />
                  <button name="visibility" value={event.is_visible ? "hide" : "show"} className="rounded-lg border border-amber-800 px-3 py-2 font-semibold text-amber-300 hover:bg-amber-950">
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
