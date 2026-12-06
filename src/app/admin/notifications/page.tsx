"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import BroadcastContent from "@/components/notifications/BroadcastContent";
import { broadcastArtwork, type BroadcastArtwork, type StudentBroadcast } from "@/lib/student-broadcasts";

const endpoint = "/api/student-notifications";
const control = "mt-1 w-full rounded-lg border border-blue-200 bg-white p-3 text-slate-950";

export default function AdminNotificationsPage() {
  const [history, setHistory] = useState<StudentBroadcast[]>([]);
  const [historyError, setHistoryError] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [artwork, setArtwork] = useState<BroadcastArtwork>("myra");
  const [popup, setPopup] = useState(true);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const attempt = useRef<{ id: string; draft: string } | null>(null);

  async function loadHistory(signal?: AbortSignal) {
    try {
      const response = await fetch(endpoint + "?view=admin", { signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (signal?.aborted) return;
      setHistory(data.notifications);
      setHistoryError(false);
    } catch {
      if (!signal?.aborted) setHistoryError(true);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !title.trim() || !message.trim()) return;
    if (!window.confirm("Send this announcement to all students?")) return;
    const draft = { title: title.trim(), message: message.trim(), artwork, popup };
    const signature = JSON.stringify(draft);
    setSending(true);
    setFailed(false);
    setStatus("");
    try {
      const id = attempt.current?.draft === signature ? attempt.current.id : crypto.randomUUID();
      attempt.current = { id, draft: signature };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", id, ...draft }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Unable to publish the announcement.");
      }
      attempt.current = null;
      setTitle("");
      setMessage("");
      setStatus("Published to the student notification inbox.");
      await loadHistory();
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : "Unable to publish the announcement.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 text-slate-950">
      <header className="border-b border-blue-100 pb-5">
        <h1 className="text-3xl font-semibold tracking-tight">Student notifications</h1>
        <p className="mt-2 text-slate-600">Publish an announcement to every student inbox.</p>
      </header>
      <div className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={send}>
          <fieldset disabled={sending} className="space-y-4">
            <label className="block font-medium">Title
              <input className={control} value={title} onChange={event => setTitle(event.target.value)} required maxLength={100} />
            </label>
            <label className="block font-medium">Message
              <textarea className={control} value={message} onChange={event => setMessage(event.target.value)} required maxLength={600} rows={5} />
            </label>
            <label className="block font-medium">Artwork
              <select className={control} value={artwork} onChange={event => setArtwork(event.target.value as BroadcastArtwork)}>
                {Object.entries(broadcastArtwork).map(([value, asset]) => <option key={value} value={value}>{asset.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={popup} onChange={event => setPopup(event.target.checked)} className="size-4 accent-blue-700" />
              Show a popup on student pages for 24 hours
            </label>
            <button type="submit" disabled={!title.trim() || !message.trim()} className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">
              {sending ? "Publishing…" : "Send to all students"}
            </button>
          </fieldset>
          {status && <p role="status" className={failed ? "mt-3 text-red-700" : "mt-3 text-green-800"}>{status}</p>}
        </form>
        <section aria-label="Announcement preview" className="self-start rounded-xl border border-blue-100 bg-blue-50 p-5">
          <h2 className="mb-4 text-sm font-semibold text-blue-900">Preview</h2>
          <BroadcastContent announcement={{ title: title || "Announcement title", message: message || "Your message will appear here.", artwork }} />
        </section>
      </div>
      <section className="border-t border-blue-100 pt-6">
        <h2 className="mb-4 text-xl font-semibold">Recent announcements</h2>
        {historyError && <p role="status" className="text-red-700">Unable to load recent announcements.</p>}
        {!historyError && history.length === 0 && <p className="text-slate-600">No announcements to show.</p>}
        <ul className="divide-y divide-blue-100">
          {history.map(item => <li key={item.id} className="py-4">
            <BroadcastContent announcement={item} />
            <p className="mt-2 text-sm text-slate-600">{new Date(item.created_at).toLocaleString()} · {item.popup ? "Inbox and popup" : "Inbox"}</p>
          </li>)}
        </ul>
      </section>
    </div>
  );
}
