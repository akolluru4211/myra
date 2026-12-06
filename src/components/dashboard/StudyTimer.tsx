"use client";

import { useEffect, useState } from "react";
import { Clock3, RotateCcw } from "lucide-react";

const durations = [15, 25, 45];

export default function StudyTimer() {
  const [minutes, setMinutes] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [end, setEnd] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (end === null) return;
    function tick() {
      const seconds = Math.max(0, Math.ceil((end! - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) {
        setEnd(null);
        setCompleted(true);
      }
    }
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [end]);

  function selectDuration(duration: number) {
    setMinutes(duration);
    setRemaining(duration * 60);
    setEnd(null);
    setCompleted(false);
  }

  function toggle() {
    if (end !== null) {
      setRemaining(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
      setEnd(null);
      return;
    }
    const seconds = remaining || minutes * 60;
    setRemaining(seconds);
    setEnd(Date.now() + seconds * 1000);
    setCompleted(false);
  }

  const time = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;

  return (
    <section aria-labelledby="quick-study-timer" className="min-w-0 border-t border-blue-100 py-5 lg:border-l lg:border-t-0 lg:pl-6">
      <h2 id="quick-study-timer" className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <Clock3 size={17} className="text-blue-700" aria-hidden="true" /> Study timer
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Study duration">
        {durations.map(duration => (
          <button key={duration} type="button" disabled={end !== null} aria-pressed={minutes === duration}
            onClick={() => selectDuration(duration)}
            className={`min-h-9 rounded-md px-2.5 text-xs font-semibold disabled:opacity-60 ${minutes === duration ? "bg-blue-100 text-blue-900" : "text-slate-700 hover:bg-blue-50"}`}>
            {duration} min
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span role="timer" className="min-w-[4.2rem] text-2xl font-semibold tabular-nums text-slate-950">{time}</span>
        <button type="button" onClick={toggle} className="min-h-10 rounded-lg bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800">
          {end !== null ? "Pause" : remaining < minutes * 60 && remaining > 0 ? "Resume" : "Start"}
        </button>
        <button type="button" title="Reset study timer" aria-label="Reset study timer" onClick={() => selectDuration(minutes)}
          className="grid size-10 place-items-center rounded-lg text-blue-800 hover:bg-blue-50">
          <RotateCcw size={17} aria-hidden="true" />
        </button>
      </div>
      {completed && <p role="status" className="mt-2 text-sm text-blue-800">Session complete. Take a short break.</p>}
    </section>
  );
}
