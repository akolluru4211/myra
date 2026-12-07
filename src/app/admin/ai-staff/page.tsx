"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Clipboard, RefreshCw } from "lucide-react";
import { staffRoles, type StaffRun } from "@/lib/ai/staff-roles";

const api = "/api/admin/ai-staff";
const statusText: Record<StaffRun["status"], string> = {
  running: "Working", review: "Ready for review", failed: "Failed", published: "Published",
};

export default function StaffPage() {
  const [role, setRole] = useState<string>(staffRoles[0].id);
  const [roleQuery, setRoleQuery] = useState("");
  const visibleRoles = staffRoles.filter((item) => `${item.name} ${item.team} ${item.id}`.toLowerCase().includes(roleQuery.trim().toLowerCase()));
  const [brief, setBrief] = useState("");
  const [runs, setRuns] = useState<StaffRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [publication, setPublication] = useState("");
  const selected = staffRoles.find(item => item.id === role)!;

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(api, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Staff activity is unavailable.");
      setRuns(data.runs);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Staff activity is unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const working = busy || runs.some(run => run.status === "running");
  useEffect(() => {
    if (!working) return;
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [working, refresh]);

  async function send(body: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The request failed.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request failed.");
      return false;
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send({ action: "assign", role, brief })) {
      setBrief("");
      setNotice("Draft ready for review in Activity.");
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send({ action: "publish", id: reviewId, text: publication })) {
      setReviewId(null);
      setPublication("");
      setNotice("Published to EdWorld updates.");
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Draft copied.");
    } catch {
      setError("Clipboard access is unavailable. You can select and copy the draft text.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-blue-100 pb-6">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight">AI staff</h1>
          <p className="mt-2 text-slate-600">Assign work to EdWorld’s AI staff and review their drafts.</p>
        </div>
        <Link href="/updates" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700">
          EdWorld updates <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>

      <div className="grid gap-8 py-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="AI staff roles" className="min-w-0">
          <label htmlFor="staff-role-search" className="text-sm font-semibold">Find a role</label>
          <input id="staff-role-search" type="search" value={roleQuery} onChange={event => setRoleQuery(event.target.value)} className="my-2 min-h-11 w-full rounded-lg border border-blue-200 bg-white px-3 text-base" />
          <p className="mb-2 text-sm text-slate-600">{visibleRoles.length} roles</p>
          <div className="grid max-h-80 grid-cols-2 gap-1 overflow-y-auto lg:max-h-[32rem] lg:grid-cols-1">
          {visibleRoles.map(item => {
            const latest = runs.find(run => run.role_id === item.id);
            return (
              <button type="button" key={item.id} aria-pressed={role === item.id}
                onClick={() => setRole(item.id)}
                className={`min-w-0 rounded-lg px-3 py-2 text-left hover:bg-blue-50 ${role === item.id ? "bg-blue-50 text-blue-800" : "text-slate-950"}`}>
                <span className="block text-sm font-semibold">{item.name}</span>
                <span className="block text-xs text-slate-600">{latest ? statusText[latest.status] : item.team}</span>
              </button>
            );
          })}
          </div>
        </nav>

        <form onSubmit={assign} className="min-w-0 space-y-4" aria-busy={busy}>
          <div>
            <h2 className="text-2xl font-semibold">{selected.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{selected.brief}</p>
          </div>
          <label htmlFor="staff-brief" className="block text-sm font-semibold">Assignment brief</label>
          <textarea id="staff-brief" required maxLength={4000} rows={6} value={brief}
            onChange={event => setBrief(event.target.value)}
            placeholder="Describe the deliverable, audience, and facts the agent should use."
            className="w-full rounded-lg border border-blue-200 bg-white p-3 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200" />
          <button disabled={busy || !brief.trim()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Assign to {selected.name}
          </button>
          {working && <p role="status" className="text-sm text-slate-600">An assignment is in progress.</p>}
        </form>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-3 text-sm text-blue-800">{notice}</p>}

      <section aria-labelledby="staff-activity">
        <div className="flex items-center justify-between border-b border-blue-100 py-4">
          <h2 id="staff-activity" className="text-2xl font-semibold">Activity</h2>
          <button type="button" onClick={() => { setError(""); void refresh(); }} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700">
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
        {loading && <p role="status" className="py-5 text-sm text-slate-600">Loading staff activity…</p>}
        {!loading && !runs.length && !error && <p className="py-5 text-slate-600">Assignments will appear here.</p>}
        <ul className="divide-y divide-blue-100">
          {runs.map(run => (
            <li key={run.id} className="space-y-3 py-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">{staffRoles.find(item => item.id === run.role_id)?.name || run.role_id}</span>
                <span className="text-sm text-blue-800">{statusText[run.status]}</span>
                <time className="text-sm text-slate-600" dateTime={run.created_at}>
                  {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(run.created_at))} IST
                </time>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-slate-600">{run.brief}</p>
              {run.output && (
                <details className="rounded-lg bg-blue-50 px-4 py-3">
                  <summary className="cursor-pointer text-sm font-semibold">View {run.published_text ? "published update" : "draft"}</summary>
                  <p className="my-3 whitespace-pre-wrap break-words text-sm leading-6">{run.published_text || run.output}</p>
                  {run.model && <p className="mb-3 text-xs text-slate-600">Model {run.model}</p>}
                  <div className="flex flex-wrap gap-4 text-sm font-semibold text-blue-800">
                    <button type="button" onClick={() => void copy(run.published_text || run.output!)} className="inline-flex items-center gap-1">
                      <Clipboard size={15} aria-hidden="true" /> Copy text
                    </button>
                    <button type="button" onClick={() => {
                      setBrief((run.published_text || run.output!).slice(0, 4000));
                      document.getElementById("staff-brief")?.focus();
                    }}>
                      Use in next assignment
                    </button>
                    {run.role_id === "social" && run.status === "review" && (
                      <button type="button" onClick={() => { setReviewId(run.id); setPublication(run.output!.slice(0, 4000)); }}>
                        Review for EdWorld
                      </button>
                    )}
                  </div>
                  {reviewId === run.id && (
                    <form onSubmit={publish} className="mt-4 space-y-3">
                      <label htmlFor="staff-publication" className="block text-sm font-semibold">Public update text</label>
                      <textarea id="staff-publication" value={publication} maxLength={4000} required rows={5}
                        onChange={event => setPublication(event.target.value)}
                        className="w-full rounded-lg border border-blue-200 bg-white p-3 text-sm" />
                      <p className="text-sm text-slate-600">This text will appear on the public EdWorld updates page.</p>
                      <button disabled={busy || !publication.trim()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                        Publish to EdWorld
                      </button>
                    </form>
                  )}
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

