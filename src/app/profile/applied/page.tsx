import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const externalLabels: Record<string, string> = {
  external_hackathon: "Hackathon · registration self-reported",
  external_internship: "Internship · application self-reported",
  external_job: "Job · application self-reported",
};

function externalLink(value: unknown): string | undefined {
  if (typeof value !== "string" || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol === "https:" && !url.username && !url.password) return url.href;
}

export default async function AppliedPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirectUrl=%2Fprofile%2Fapplied");

  const [tracked, submitted] = await Promise.all([
    supabase.from("job_applications_pipeline")
      .select("id, company_name, job_title, job_url, source, status, applied_at")
      .eq("user_id", user.id).neq("status", "saved").order("applied_at", { ascending: false }),
    supabase.from("job_applications").select("id, status, applied_at, jobs(id, title, company)")
      .eq("user_id", user.id).order("applied_at", { ascending: false }),
  ]);

  const items = [
    ...(tracked.data ?? []).map(item => ({
      id: `tracked-${item.id}`,
      group: item.source === "external_hackathon" ? "registrations" : "applications",
      title: item.job_title,
      organization: item.company_name,
      status: Object.hasOwn(externalLabels, item.source) ? externalLabels[item.source] : item.status,
      appliedAt: item.applied_at,
      href: externalLink(item.job_url),
    })),
    ...(submitted.data ?? []).map(item => {
      const job = Array.isArray(item.jobs) ? item.jobs[0] : item.jobs;
      return {
        id: `submitted-${item.id}`,
        group: "applications",
        title: job?.title ?? "Job application",
        organization: job?.company,
        status: item.status,
        appliedAt: item.applied_at,
        href: job?.id ? `/jobs/${encodeURIComponent(job.id)}` : undefined,
      };
    }),
  ].sort((a, b) => (Date.parse(b.appliedAt ?? "") || 0) - (Date.parse(a.appliedAt ?? "") || 0));

  return (
    <section className="mx-auto w-full min-w-0 max-w-4xl space-y-6 pb-8 sm:pt-3">
      <div>
        <Link href="/profile" className="text-sm font-semibold text-blue-800 hover:underline">Back to profile</Link>
        <h1 className="mt-3 text-[1.75rem] sm:text-4xl lg:text-[2.5rem] font-semibold leading-tight tracking-tight text-slate-950">Applications & registrations</h1>
        <p className="mt-1 text-sm text-slate-600">
          Applications submitted here and activity you logged elsewhere.
        </p>
      </div>
      {(tracked.error || submitted.error) && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Some records couldn’t load. Refresh to try again.
        </p>
      )}
      {[{ id: "applications", title: "Applications", empty: "No applications yet." }, { id: "registrations", title: "Registrations", empty: "No registrations yet." }].map(group => {
        const entries = items.filter(item => item.group === group.id);
        return <section key={group.id} className="border-t border-slate-200 pt-4">
          <h2 className="text-lg font-semibold text-slate-950">{group.title}</h2>
          {entries.length ? <ul className="divide-y divide-slate-200">
          {entries.map(item => (
            <li key={item.id} className="grid min-w-0 gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <div>
                <h3 className="font-semibold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600">{item.organization}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {item.status?.replace(/_/g, " ")}
                  {item.appliedAt && ` · ${new Date(item.appliedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`}
                </p>
              </div>
              {item.href && <a href={item.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800 hover:underline">View listing</a>}
            </li>
          ))}
          </ul> : !tracked.error && !submitted.error && <p className="mt-2 text-sm text-slate-600">{group.empty}</p>}
        </section>;
      })}
      <Link href="/career" className="inline-flex rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
        Browse opportunities
      </Link>
    </section>
  );
}
