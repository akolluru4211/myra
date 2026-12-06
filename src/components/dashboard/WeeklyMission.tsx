"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag } from "lucide-react";

const steps = [
  { id: "learn", title: "Finish one lesson", detail: "Pick a skill you want to improve.", href: "/learn" },
  { id: "practice", title: "Rehearse one interview answer", detail: "Use the mock interview studio to practice out loud.", href: "/interviews" },
  { id: "proof", title: "Save a piece of work", detail: "Add a project that shows what you learned.", href: "/projects" },
];

function weekKey() {
  const date = new Date(Date.now() + 330 * 60_000);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export default function WeeklyMission({ userId }: { userId: string }) {
  const [week, setWeek] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const storageKey = week ? `edworld-weekly-mission:${userId}:${week}` : null;

  useEffect(() => {
    const update = () => setWeek(weekKey());
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      setChecked(Array.isArray(saved) ? steps.filter(step => saved.includes(step.id)).map(step => step.id) : []);
    } catch {
      setChecked([]);
    }
  }, [storageKey]);

  function toggle(id: string) {
    if (!storageKey) return;
    const next = checked.includes(id) ? checked.filter(item => item !== id) : [...checked, id];
    setChecked(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  }

  return (
    <section className="border-y border-blue-100 py-5 sm:py-6" aria-labelledby="weekly-mission">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="weekly-mission" className="flex items-center gap-2 text-xl font-bold text-slate-950">
            <Flag size={20} aria-hidden="true" className="text-blue-700" /> This week’s mission
          </h2>
          <p className="mt-1 text-sm text-slate-600">Learn a skill, practice it, then save something that shows your progress.</p>
        </div>
        <p role="status" className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-900">{checked.length} of 3 complete</p>
      </div>
      <ul className="mt-3 divide-y divide-blue-100">
        {steps.map(step => (
          <li key={step.id} className="flex items-center gap-3 py-2">
            <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={checked.includes(step.id)} disabled={!storageKey}
                onChange={() => toggle(step.id)} className="size-5 shrink-0 accent-blue-700" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-950">{step.title}</span>
                <span className="block text-sm text-slate-600">{step.detail}</span>
              </span>
            </label>
            <Link href={step.href} aria-label={`Open tool to ${step.title.toLowerCase()}`}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-blue-800 hover:bg-blue-50">
              <ArrowUpRight size={19} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
