"use client";

import { useCallback, useEffect, useState } from "react";

type Probe = {name:string; status:string; latencyMs:number; details:string};
type Report = {timestamp:string; services:Probe[]; uptime:number; version:string|null};

export default function SystemHealth() {
  const [report,setReport] = useState<Report|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState(false);
  const [history,setHistory] = useState<Report[]>([]);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/system-health",{cache:"no-store",signal:AbortSignal.timeout(12000)});
      if (!response.ok) throw new Error();
      const next:Report = await response.json();
      if (!Array.isArray(next.services)) throw new Error();
      setReport(next);
      setHistory(previous => [next,...previous].slice(0,10));
      setError(false);
    } catch {
      setError(true);
      setReport(null);
    } finally { setLoading(false); }
  },[]);
  useEffect(()=>{
    void refresh();
    const interval=setInterval(refresh,15000);
    return ()=>clearInterval(interval);
  },[refresh]);
  return <section className="max-w-4xl space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">System health</h1>
      <button className="rounded-lg border border-amber-700 px-4 py-2" disabled={loading} onClick={refresh}>
        {loading ? "Checking…" : "Refresh"}
      </button>
    </header>
    {error && <p role="alert">Diagnostics unavailable. The next check runs in 15 seconds.</p>}
    {report && <>
      <p>Checked {new Date(report.timestamp).toLocaleTimeString()} · Server process uptime {report.uptime}s
        {report.version && " · Build "+report.version}</p>
      <ul className="divide-y divide-amber-900">
        {report.services.map(item=><li key={item.name} className="py-4">
          <div className="flex flex-wrap justify-between gap-2"><strong>{item.name}</strong>
            <span>{item.status} · {item.latencyMs} ms</span></div>
          <p className="text-sm">{item.details}</p>
        </li>)}
      </ul>
    </>}
    {!!history.length && <details><summary>Recent checks in this session</summary>
      {history.map(row=><p className="py-2" key={row.timestamp}>{new Date(row.timestamp).toLocaleTimeString()} · {row.services.filter(s=>s.status==="CONNECTED").length} of {row.services.length} passed</p>)}
    </details>}
  </section>;
}
