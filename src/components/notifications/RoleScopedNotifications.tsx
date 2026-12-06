"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import type { StudentBroadcast } from "@/lib/student-broadcasts";
import BroadcastContent from "./BroadcastContent";

export default function RoleScopedNotifications() {
  const { user, role } = useAuth();
  return user && ["CLIENT", "STUDENT"].includes(role) ? <StudentInbox key={user.uid} /> : null;
}

function StudentInbox() {
  const [items, setItems] = useState<StudentBroadcast[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch("/api/student-notifications", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data: { notifications: StudentBroadcast[] } = await response.json();
        if (controller.signal.aborted) return;
        setItems(previous => {
          const alreadyRead = new Set(previous.filter(item => item.read).map(item => item.id));
          return data.notifications.map(item => alreadyRead.has(item.id) ? { ...item, read: true } : item);
        });
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const unread = items.filter(item => !item.read);
  const popup = unread.find(item => item.popup);
  async function markRead(ids: string[]) {
    setSaving(true);
    try {
      const response = await fetch("/api/student-notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read", ids }),
      });
      if (!response.ok) throw new Error();
      setItems(previous => previous.map(item => ids.includes(item.id) ? { ...item, read: true } : item));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(value => !value)}
        aria-expanded={open} aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}
        className="relative grid size-11 place-items-center rounded-lg text-slate-600 hover:bg-blue-50">
        <Bell size={19} />
        {unread.length > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-blue-600 ring-2 ring-white" />}
      </button>
      {open && <>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <section aria-label="Notification inbox" className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-5rem))] overflow-hidden rounded-xl border border-blue-100 bg-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 px-4 py-2">
            <h2 className="font-semibold text-slate-950">Notifications</h2>
            {unread.length > 0 && <button type="button" disabled={saving} className="min-h-10 text-sm text-blue-700 hover:underline" onClick={() => void markRead(unread.map(item => item.id))}>Mark all as read</button>}
            <button type="button" aria-label="Close notifications" className="grid size-10 place-items-center" onClick={() => setOpen(false)}><X size={18} /></button>
          </div>
          {error && <p role="status" className="px-4 py-3 text-sm text-red-700">Unable to sync notifications. Try again shortly.</p>}
          <div className="max-h-[55vh] divide-y divide-blue-100 overflow-auto">
            {!items.length && !error && <p className="p-5 text-sm text-slate-600">No announcements yet.</p>}
            {items.map(item => <div key={item.id} className={item.read ? "p-4" : "bg-blue-50 p-4"}>
              <BroadcastContent announcement={item} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time>
                {!item.read && <button type="button" disabled={saving} onClick={() => void markRead([item.id])} className="min-h-9 text-blue-700 hover:underline">Mark as read</button>}
              </div>
            </div>)}
          </div>
        </section>
      </>}
      {popup && !open && createPortal(
        <aside aria-label="EdWorld announcement" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 max-h-[65dvh] overflow-auto rounded-2xl border border-blue-200 bg-white p-4 shadow-xl sm:left-auto sm:right-6 sm:w-96 lg:bottom-6">
          <div aria-live="polite"><BroadcastContent announcement={popup} /></div>
          {error && <p role="status" className="mt-2 text-sm text-red-700">Unable to sync notifications. Try again shortly.</p>}
          <button type="button" disabled={saving} className="mt-2 min-h-11 rounded-lg px-3 font-medium text-blue-700 hover:bg-blue-50" onClick={() => void markRead([popup.id])}>Dismiss</button>
        </aside>,
        document.body
      )}
    </div>
  );
}
