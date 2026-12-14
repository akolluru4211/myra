"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function DailyReview({ uid, goal, step }: {
  uid: string;
  goal: string;
  step: { label: string; href: string; detail: string };
}) {
  const [day, setDay] = useState("");
  const [review, setReview] = useState("");
  const key = ["edworld-checkin", uid, goal, day, step.href].join(":");
  useEffect(() => {
    const refresh = () => setDay(new Date().toLocaleDateString("en-CA"));
    refresh();
    const timer = setInterval(refresh, 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    try { setReview(localStorage.getItem(key) || ""); } catch { setReview(""); }
  }, [key]);
  function choose(value: string) {
    const next = value === review ? "" : value;
    setReview(next);
    try { localStorage.setItem(key, next); } catch { /* Session only */ }
  }

  return <div className="mt-4 border-t border-[var(--border)] pt-3 text-sm">
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
      <span>Today’s check-in</span>
      {["Made progress", "Stuck"].map(value =>
        <button key={value} type="button" aria-pressed={review === value}
          className="min-h-11 underline-offset-4 hover:underline aria-pressed:font-bold aria-pressed:underline"
          onClick={() => choose(value)}>{review === value && "✓ "}{value}</button>)}
      <Link className="inline-flex min-h-11 items-center hover:underline sm:ml-auto" href="/career/readiness">View skill gaps →</Link>
    </div>
    {review && <div className="flex flex-wrap items-center gap-x-5" aria-live="polite">
      {review === "Stuck" ?
        <button className="min-h-11 text-left underline" onClick={() => window.dispatchEvent(new CustomEvent("open-myra-copilot", {
          detail: { prompt: "Help me get unstuck on my " + goal + " goal: " + step.label + ". " + step.detail + " Give me one small action and a way to check it." }
        }))}>Break this down with Myra</button> :
        <Link className="inline-flex items-center min-h-11 underline" href="/career/evidence">Save what you did</Link>}
      <Link className="inline-flex items-center min-h-11 underline" href={"/contact?feedback=" + goal}>Share feedback</Link>
    </div>}
  </div>;
}
