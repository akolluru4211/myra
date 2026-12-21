"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles, Calendar, CheckCircle2, BookOpen, Bell, Trophy,
  Briefcase, Hammer, ArrowRight, Loader2, AlertCircle, SlidersHorizontal,
  Zap, Users
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import EdThonSpotlight from "@/components/EdThonSpotlight";
import { useAuth } from "@/lib/auth-context";

interface TodayData {
  goals: string[];
  onboardingSkipped: boolean;
  projects: { id: string; name: string; category: string; stage: string; progress_pct: number }[];
  upcomingEvents: { id: string; title: string; organizer: string; category: string; prize_pool: string }[];
  notifications: { id: string; title: string; message: string; link?: string; is_read: boolean }[];
  squads: { id: string; name: string; purpose: string }[];
  resumes: { id: string; title: string; target_role: string; last_ats_score: number | null }[];
}

export default function EdTodayDashboardPage() {
  return (
    <AuthGuard>
      <EdTodayContent />
    </AuthGuard>
  );
}

function EdTodayContent() {
  const { user, profile } = useAuth();
  const [today, setToday] = useState<TodayData | null>(null);
  const [myraPrompt, setMyraPrompt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadToday = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/today", { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load EdToday");
      setToday(json.today);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load your daily dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadToday();
  }, [loadToday]);

  const openMyra = (prompt?: string, quickAction?: string) => {
    window.dispatchEvent(new CustomEvent("edworld:open-myra", { detail: { prompt, quickAction } }));
  };

  // Display-only fallback. Never infer session, permissions or onboarding from storage.
  const [cached, setCached] = useState<{uid: string; name: string; targetRole: string} | null>(null);
  useEffect(() => {
    if (!user?.uid) return;
    const key = "edtoday:display:" + user.uid;
    try {
      if (profile) {
        sessionStorage.setItem(key, JSON.stringify({name: profile.name, targetRole: profile.targetRole}));
      }
      const parsed = JSON.parse(sessionStorage.getItem(key) || "null");
      setCached({
        uid: user.uid,
        name: typeof parsed?.name === "string" ? parsed.name : "",
        targetRole: typeof parsed?.targetRole === "string" ? parsed.targetRole : "",
      });
    } catch { setCached(null); }
  }, [user?.uid, profile]);
  const fallback = cached?.uid === user?.uid && !profile ? cached : null;
  const targetRole = profile?.targetRole || fallback?.targetRole;
  const firstName = (profile?.name || user?.name || fallback?.name || "Student").split(" ")[0];
  const goals = today?.goals || [];
  const showCareer =
    goals.length === 0 ||
    goals.some((g) => ["find_internships", "build_projects", "explore_research", "just_explore"].includes(g));

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl pb-16 lg:pb-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <EdThonSpotlight/>
        {/* 1. Greeting & Profile Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">EdToday · Your College Companion</p>
            <h1 className="text-2xl font-bold text-black mt-1">Hey {firstName}, welcome back</h1>
            <p className="text-sm text-slate-600 mt-0.5">{targetRole ? "Working toward " + targetRole : "Plan your day and pick up where you left off."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/onboarding?edit=goals"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Personalize Feed
            </Link>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              My Profile
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {/* 2. Ask Myra Quick Bar */}
        <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-black text-sm">
            <Sparkles className="w-4 h-4 text-emerald-600" /> Ask Myra AI anything today
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              openMyra(myraPrompt.trim() || undefined);
              setMyraPrompt("");
            }}
            className="flex gap-2"
          >
            <input
              value={myraPrompt}
              onChange={(e) => setMyraPrompt(e.target.value)}
              placeholder="Explain a tough topic, plan exam revision, or calculate attendance..."
              className="min-w-0 flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
              Ask Myra
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {[
              { id: "explain_topic", label: "Explain a topic" },
              { id: "exam_prep", label: "Exam prep" },
              { id: "attendance_math", label: "Attendance calculator" },
              { id: "english_practice", label: "Practice English" },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => openMyra("", chip.id)}
                className="px-2.5 py-1 text-xs font-medium rounded-full bg-white border border-slate-200 hover:border-emerald-600"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* 3. Today's Timetable & Attendance Summary */}
            <div className="border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-bold text-black text-sm flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" /> Today&apos;s Classes &amp; Attendance
              </h2>
              <p className="text-xs text-slate-600">
                No timetable or attendance entries recorded yet. EdWorld never invents attendance numbers.
              </p>
              <button
                type="button"
                onClick={() => openMyra("I have attended ___ out of ___ classes. How many can I miss while keeping 75%?", "attendance_math")}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Ask Myra to calculate attendance →
              </button>
            </div>

            {/* 4. Campus Announcements & Alerts */}
            <div className="border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-bold text-black text-sm flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-600" /> Updates &amp; Announcements
              </h2>
              {!today?.notifications?.length ? (
                <p className="text-xs text-slate-500">You&apos;re all caught up — no new alerts right now.</p>
              ) : (
                <div className="space-y-2">
                  {today.notifications.slice(0, 3).map((n) => (
                    <div key={n.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div className="font-semibold text-black">{n.title}</div>
                      <div className="text-slate-600 truncate">{n.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 5. Daily 2-Minute Challenge */}
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <h2 className="font-bold text-black text-sm flex items-center gap-2">
                  <Zap className="w-4 h-4 text-emerald-600" /> 2-Minute Daily Challenge
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Quick aptitude, GK, vocabulary, or tech check — no pressure, learn something in 2 minutes.
                </p>
              </div>
              <Link href="/daily" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
                Start Today&apos;s Challenge <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 6. Notes & Learning Resources */}
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <h2 className="font-bold text-black text-sm flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-600" /> Notes &amp; Exam Prep
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Beginner-friendly lessons, focus timer, aptitude, and coding practice.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/learn" className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-black hover:bg-slate-200">
                  EdLearn
                </Link>
                <Link href="/dsa" className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-black hover:bg-slate-200">DSA practice</Link>
                <Link href="/focus" className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-black hover:bg-slate-200">
                  Focus Timer
                </Link>
                <Link href="/aptitude" className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-black hover:bg-slate-200">
                  Aptitude
                </Link>
              </div>
            </div>

            {/* 7. Upcoming Events */}
            <div className="border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-black text-sm flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-600" /> Upcoming Events
                </h2>
                <Link href="/events" className="text-xs font-semibold text-emerald-700 hover:underline">All</Link>
              </div>
              {!today?.upcomingEvents?.length ? (
                <p className="text-xs text-slate-500">No upcoming events listed yet.</p>
              ) : (
                <div className="space-y-2">
                  {today.upcomingEvents.slice(0, 3).map((ev) => (
                    <Link key={ev.id} href="/events" className="block p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-emerald-500 text-xs">
                      <div className="font-semibold text-black truncate">{ev.title}</div>
                      <div className="text-slate-600">{ev.organizer} · {ev.prize_pool || ev.category}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* 8. Scholarships & Earning Opportunities */}
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <h2 className="font-bold text-black text-sm flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-600" /> Scholarships &amp; Opportunities
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Verified internships, student grants, and campus-friendly opportunities.
                </p>
              </div>
              <Link href="/opportunities" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
                Explore Opportunities <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 9. Community & Squads */}
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <h2 className="font-bold text-black text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" /> Your Squads &amp; Community
                </h2>
                {today?.squads?.length ? (
                  <div className="mt-2 space-y-1.5">
                    {today.squads.map((sq) => (
                      <Link key={sq.id} href={`/squads/${sq.id}`} className="block text-xs font-semibold text-black hover:text-emerald-700">
                        • {sq.name} ({sq.purpose})
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 mt-1">Find study partners, clubs, or hackathon teammates.</p>
                )}
              </div>
              <Link href="/squads" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
                Open Community <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 10. Continue Your Projects (shown prominently when relevant or active) */}
            {showCareer && (
              <div className="md:col-span-2 border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-black text-sm flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-emerald-600" /> Continue Building &amp; Career Prep
                  </h2>
                  <Link href="/edbuild" className="text-xs font-semibold text-emerald-700 hover:underline">Build Studio</Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Link href="/edbuild" className="p-3 rounded-lg border border-slate-200 hover:border-emerald-500 text-xs">
                    <div className="font-bold text-black">EdBuild Projects</div>
                    <div className="text-slate-600 mt-0.5">
                      {today?.projects?.length ? `${today.projects.length} active project(s)` : "Start or join a student project"}
                    </div>
                  </Link>
                  <Link href="/resumes" className="p-3 rounded-lg border border-slate-200 hover:border-emerald-500 text-xs">
                    <div className="font-bold text-black">ATS Resume Studio</div>
                    <div className="text-slate-600 mt-0.5">
                      {today?.resumes?.length ? `${today.resumes.length} saved resume(s)` : "Build your first ATS resume"}
                    </div>
                  </Link>
                  <Link href="/interviews" className="p-3 rounded-lg border border-slate-200 hover:border-emerald-500 text-xs">
                    <div className="font-bold text-black">AI Mock Interview</div>
                    <div className="text-slate-600 mt-0.5 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Practice at your own pace
                    </div>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
