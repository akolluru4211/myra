"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

type Turn = { question: string; text: string; mode: string; action?: { href: string; label: string } };

export default function StudentMyra() {
  const { user, profile } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ai, setAi] = useState(false);

  useEffect(() => {
    function open(event: Event) {
      const prompt = (event as CustomEvent).detail?.prompt;
      if (typeof prompt === "string") setDraft(prompt);
      if ((event as CustomEvent).detail?.mode === "guide") setAi(false);
      if (!dialog.current?.open) dialog.current?.showModal();
      input.current?.focus();
    }
    const close = () => dialog.current?.close();
    window.addEventListener("open-myra-copilot", open);
    window.addEventListener("close-myra-copilot", close);
    return () => {
      pending.current?.abort();
      window.removeEventListener("open-myra-copilot", open);
      window.removeEventListener("close-myra-copilot", close);
    };
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, busy, error]);

  async function ask(value: string) {
    const question = value.trim();
    if (!question || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 24000);
    setBusy(question);
    setDraft("");
    setError("");
    try {
      let goal = null;
      try { if (user?.uid) goal = localStorage.getItem("edworld_dashboard_goal_" + user.uid); } catch {}
      const response = await fetch("/api/ai/myra", {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, goal, role: profile?.targetRole, ai,
          history: ai ? JSON.stringify(turns.filter(t => t.mode === "Myra AI").slice(-3)) : "" })
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.text) {
        setError(data?.error || "Myra could not connect. Try again.");
        setDraft(question);
      } else setTurns(old => [...old, { ...data, question }]);
    } catch {
      setDraft(question);
      setError("Connection interrupted. Try again or switch off AI for a quick guide.");
    } finally {
      clearTimeout(timer);
      pending.current = null;
      setBusy("");
    }
  }

  return <dialog ref={dialog} aria-label="Myra" className="student-myra"
    onClose={() => window.dispatchEvent(new CustomEvent("close-myra-copilot"))}>
    <div className="flex min-w-0 shrink-0 items-center gap-2 border-b border-[var(--border)] p-4">
      <Image src="/images/myra-dashboard.jpg" alt="" width={44} height={44} className="size-11 rounded-full object-cover" />
      <strong className="min-w-0 flex-1 text-lg">Myra</strong>
      <button disabled={!!busy} onClick={() => { setTurns([]); setDraft(""); setError(""); }}>Clear</button>
      <button aria-label="Close Myra" className="grid size-11 place-items-center" onClick={() => dialog.current?.close()}><X /></button>
    </div>
    <div role="log" aria-label="Myra quick guide conversation" aria-live="polite" aria-busy={!!busy} ref={log} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
      {!turns.length && !busy && <>
        <h2 className="text-xl font-semibold">What’s next{profile?.targetRole ? " for " + profile.targetRole : ""}?</h2>
        {["Plan my next step", "Plan my study session", "Practise a project interview", "Improve my résumé", "Find job matches"].map((label,i) =>
          <button key={label} className="flex w-full items-center gap-3 text-left hover:underline" onClick={() => { setDraft(label); input.current?.focus(); }}>
            {i > 0 && i < 3 && <Image src={"/images/edworld-" + (i === 2 ? "interview" : "coding") + "-practice.webp"} width={48} height={48} alt="" className="rounded-lg" />}
            {label}
          </button>)}
      </>}
      {turns.map((turn,i) => <div key={i}>
        <p className="ml-auto w-fit max-w-[90%] rounded-xl bg-[var(--brand-wash)] p-3">{turn.question}</p>
        <small>{turn.mode}</small>
        <p className="whitespace-pre-wrap">{turn.text}</p>
        {turn.action && <Link className="inline-block py-2 underline" href={turn.action.href} onClick={() => dialog.current?.close()}>{turn.action.label} →</Link>}
      </div>)}
      {busy && <p>{busy}<br />Thinking…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
    <form className="shrink-0 border-t border-[var(--border)] p-4" onSubmit={e => { e.preventDefault(); ask(draft); }}>
      <label className="flex items-center gap-2 text-sm min-h-11"><input type="checkbox" checked={ai} onChange={e => setAi(e.target.checked)} />
        {ai ? "AI receives chat, role, course progress and project title." : "Enable AI for detailed answers"}</label>
      <div className="mt-3 flex items-end gap-2">
        <textarea ref={input} rows={2} maxLength={4000} readOnly={!!busy} value={draft} onChange={e => setDraft(e.target.value)}
          aria-label="Message Myra" placeholder="Ask Myra…" className="min-w-0 flex-1 rounded-xl border p-3 text-base"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }} />
        <button aria-label="Send" disabled={!!busy || !draft.trim() || draft.length > 4000} className="btn-primary grid size-11 place-items-center rounded-full"><ArrowUp /></button>
      </div>
      {draft.length > 4000 && <small>Shorten your message to 4,000 characters.</small>}
    </form>
  </dialog>;
}
