"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { records } from "@/lib/staff-client";
import type { EmployeeOKR, EmployeeTask } from "@/lib/types";

export default function EmployeePerformancePage() {
  const { user } = useAuth();
  const [data, setData] = useState<{owner:string; tasks:EmployeeTask[]; goals:EmployeeOKR[]}>();
  const [report,setReport] = useState<{owner:string; days:string; reviews:{id:string;review_period:string;overall_rating:string|null;strengths:string;improvements:string}[]}>();
  const [error, setError] = useState(false);
  const id = user?.uid;
  useEffect(() => {
    if (!id) return;
    let active = true;
    setError(false);
    fetch("/api/employee/performance",{cache:"no-store"}).then(r=>r.ok?r.json():null)
      .then(result=>{ if (active && result) setReport({...result,owner:id}); }).catch(()=>{});
    records()
      .then(({tasks, goals}) => { if (active) setData({owner:id, tasks, goals}); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id]);

  return <section className="mx-auto max-w-3xl space-y-6 py-6">
    <Link className="underline" href="/employee">← Employee workspace</Link>
    <h1>My performance</h1>
    {report && report.owner===id ? <>
      <p>{report.days} days with attendance recorded in the last 30 days</p>
      {!report.reviews.length && <p>No finalized reviews.</p>}
      {report.reviews.map(row=><article key={row.id}>
        <h2>{row.review_period} {row.overall_rating && " · " + row.overall_rating + "/5"}</h2>
        <p>{row.strengths}</p><p>{row.improvements}</p>
      </article>)}
    </> : <p>Attendance and review data unavailable.</p>}
    <p>Your current tasks and goals.</p>
    {error ? <p role="alert">Could not load your work.</p> : !data || data.owner !== id ? <p>Loading…</p> : <>
      <h2>Tasks</h2>
      {data.tasks.length ? <p>{data.tasks.filter(t => t.status === "COMPLETED").length} of {data.tasks.length} completed</p> : <p>No tasks recorded.</p>}
      <h2>Goals and manager feedback</h2>
      {!data.goals.length && <p>No goals recorded.</p>}
      {data.goals.map(g => <article key={g.id} className="border-t border-[var(--border)] py-4">
        <h3>{g.objective}</h3><p>{g.quarter} · {g.overallProgress}% complete</p>
        {g.managerNotes && <p>{g.managerNotes}</p>}
      </article>)}
    </>}
  </section>;
}
