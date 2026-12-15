"use client";

import EdThonSpotlight from "@/components/EdThonSpotlight";

export const dynamic = "force-dynamic";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, ExternalLink, Loader2, Search, Sparkles, Trophy, Users } from "lucide-react";

interface EventItem {
  id: string;
  title: string;
  organizer: string;
  category: string;
  mode: string;
  is_free: boolean;
  prize_pool: string;
  description: string;
  registration_deadline: string;
  registration_url: string;
  skills: string[];
  team_size: string;
  is_saved?: boolean;
}

export default function EventsPage() {
  const [ad,setAd] = useState<{company:string;title:string;description:string;url:string}|null>(null);
  const [failed,setFailed] = useState(false);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/events?placement=events", { credentials: "include" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) throw Error();
        if (active) {
          setAd(json.sponsored);
          setEvents(json.events || []);
        }
      } catch { if (active) setFailed(true); } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const categories = ["ALL", ...Array.from(new Set(events.map((e) => e.category).filter(Boolean)))];
  const filtered = events.filter((ev) => {
    const catOk = category === "ALL" || ev.category === category;
    const q = search.trim().toLowerCase();
    const searchOk =
      !q ||
      ev.title?.toLowerCase().includes(q) ||
      ev.organizer?.toLowerCase().includes(q) ||
      ev.description?.toLowerCase().includes(q);
    return catOk && searchOk;
  });

  return (
    <div className="w-full max-w-6xl mx-auto py-6 px-4 space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-blue-100 pb-5">
        <div>
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#2563EB]">
            EdWorld Live Competitions &amp; Drives
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 font-display mt-1">
            Events, Hackathons &amp; Hiring Challenges
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Register for upcoming challenges and form verified teams in EdBuild.
          </p>
        </div>

        <Link
          href="/edbuild"
          className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0"
        >
          <Users className="w-4 h-4" />
          <span>Form a Team in EdBuild</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <EdThonSpotlight/>
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hackathons, organizers, or topics..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                category === cat
                  ? "bg-[#2563EB] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {ad && !search && category === "ALL" && <aside aria-label="Sponsored" className="border-y border-[var(--border)] py-4 space-y-2">
        <p className="text-sm">Sponsored · {ad.company}</p>
        <a href={ad.url} className="inline-flex items-center gap-2 text-lg font-semibold underline" target="_blank" rel="sponsored noopener noreferrer">{ad.title}<ExternalLink size={16}/></a>
        <p>{ad.description}</p>
      </aside>}
      {failed ? <p role="alert">Events unavailable. <button className="underline" onClick={()=>location.reload()}>Try again</button></p> : loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
          <span>Loading live events...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">No matching events right now</p>
          <p className="text-xs text-slate-500">Check back soon or start a project in EdBuild.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              className="rounded-3xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-blue-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] border border-blue-200 text-[10px] font-bold uppercase">
                    {ev.category || "Event"}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {ev.mode || "Online"} · {ev.is_free ? "Free" : "Paid"}
                  </span>
                </div>

                <h2 className="text-base font-extrabold text-slate-900 leading-snug">{ev.title}</h2>
                <p className="text-xs font-semibold text-slate-600">{ev.organizer}</p>
                {ev.description && (
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{ev.description}</p>
                )}

                <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 pt-1">
                  {ev.prize_pool && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 font-semibold">
                      <Trophy className="w-3 h-3" />
                      {ev.prize_pool}
                    </span>
                  )}
                  {ev.team_size && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                      <Users className="w-3 h-3" />
                      {ev.team_size}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <span className="text-[11px] font-mono text-slate-500">
                  {ev.registration_deadline
                    ? `Due ${new Date(ev.registration_deadline).toLocaleDateString()}`
                    : "Open"}
                </span>
                {ev.registration_url ? (
                  <a
                    href={ev.registration_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Register</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <Link
                    href="/edbuild"
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Join Team</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
