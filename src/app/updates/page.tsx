import { queryDb } from "@/lib/db-server";

export const dynamic = "force-dynamic";

export default async function UpdatesPage() {
  const posts = await queryDb<{ id: string; published_at: Date; published_text: string }>(
    `SELECT id, published_at, published_text FROM public.ai_staff_runs
      WHERE status = 'published' ORDER BY published_at DESC LIMIT 50`
  ).then(result => result.rows).catch(() => null);

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
      <h1 className="text-4xl font-semibold tracking-tight text-slate-950">EdWorld updates</h1>
      <div className="mt-8 divide-y divide-blue-100 border-y border-blue-100">
        {posts?.map(post => (
          <article key={post.id} className="py-6">
            <time dateTime={post.published_at.toISOString()} className="text-sm text-slate-600">
              {new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(post.published_at)}
            </time>
            <p className="mt-2 whitespace-pre-wrap break-words text-base leading-7 text-slate-950">{post.published_text}</p>
          </article>
        ))}
        {!posts?.length && <p className="py-6 text-slate-600">{posts ? "No updates have been published yet." : "Updates are temporarily unavailable."}</p>}
      </div>
    </main>
  );
}
