"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamicImport from "next/dynamic";
import CourseProgress from "@/components/dashboard/CourseProgress";
import WeeklyMission from "@/components/dashboard/WeeklyMission";
import DeferredDashboardSection, { DashboardSkeleton } from "@/components/dashboard/DeferredDashboardSection";
import styles from "./dashboard.module.css";
import {
  Sparkles,
  Mail,
  GraduationCap,
  ArrowRight,
  Target,
  Users,
  CheckCircle2,
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import { useAuth } from "@/lib/auth-context";

const StudentProgressWidget = dynamicImport(() => import("@/components/dashboard/StudentProgressWidget"), { loading: DashboardSkeleton });
const PersonalizedTimetableWidget = dynamicImport(() => import("@/components/dashboard/PersonalizedTimetableWidget"), { loading: DashboardSkeleton });
const CareerPathSelectorWidget = dynamicImport(() => import("@/components/dashboard/CareerPathSelectorWidget"), { loading: DashboardSkeleton });


export default function DashboardPage() {
  const { user, profile, subscription, isPro } = useAuth();
  const showUpgrade = !isPro || subscription?.plan === "pro";
  const upgradeDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!user?.uid || !showUpgrade) return;
    const key = "edworld-upgrade-seen-" + user.uid;
    const timer = window.setTimeout(() => {
      try {
        const lastSeen = Number(localStorage.getItem(key));
        const dialog = upgradeDialog.current;
        if (!dialog || dialog.open || document.querySelector('[role="dialog"], dialog[open]')) return;
        if (Date.now() - lastSeen < 7 * 24 * 60 * 60 * 1000) return;
        localStorage.setItem(key, String(Date.now()));
        dialog.showModal();
      } catch {
        // The dashboard banner remains available when storage is unavailable.
      }
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [user?.uid, showUpgrade]);


  // Instant hydration fallback from localStorage for immediate responsiveness after onboarding
  const [localData, setLocalData] = useState<{
    name?: string;
    targetRole?: string;
    degree?: string;
    cgpa?: string;
    completed?: boolean;
  }>({});

  // Next task resolution & data state handling
  const [nextTask, setNextTask] = useState<{
    title: string;
    actionLabel: string;
    actionHref: string;
    category: string;
  } | null>(null);

  const [loadingTask, setLoadingTask] = useState<boolean>(true);
  const [taskError, setTaskError] = useState<string | null>(null);

  const userId = user?.uid;
  const resolveNextActivity = useCallback(async () => {
    setLoadingTask(true);
    setTaskError(null);
    let recommendationFailed = false;
    try {
      const todayKey = new Date().toISOString().split("T")[0];
      
      // 1. Check daily habit checklist for uncompleted tasks first
      if (typeof window !== "undefined") {
        const savedHabit = localStorage.getItem(`edworld_habit_checklist_${todayKey}`);
        if (savedHabit) {
          try {
            const habitMap = JSON.parse(savedHabit);
            const pendingTasks = [
              { id: "habit-dsa-1", title: "Array Two-Pointers Reversal Drill", category: "DSA Practice", href: "/dsa", label: "Solve Problem" },
              { id: "habit-apt-1", title: "Quantitative: Time, Speed & Distance", category: "Daily Aptitude", href: "/daily", label: "Start Aptitude" },
              { id: "habit-apt-2", title: "Logical Reasoning: Syllogisms & Deductions", category: "Daily Aptitude", href: "/daily", label: "Start Aptitude" },
              { id: "habit-apt-3", title: "Verbal: Reading Comprehension Patterns", category: "Daily Aptitude", href: "/daily", label: "Start Aptitude" },
              { id: "habit-interview-1", title: "STAR Response: Technical Disagreements", category: "Mock Interview", href: "/interviews", label: "Launch Interview" },
            ].filter((t) => !habitMap[t.id]);

            if (pendingTasks.length > 0) {
              setNextTask({
                title: pendingTasks[0].title,
                actionLabel: pendingTasks[0].label,
                actionHref: pendingTasks[0].href,
                category: pendingTasks[0].category,
              });
              setLoadingTask(false);
              return;
            }
          } catch (e) {}
        }
      }

      // 2. Query DSA progress API if student has active session
      if (userId) {
        try {
          const res = await fetch(`/api/dsa/topics?userId=${encodeURIComponent(userId)}`, { signal: AbortSignal.timeout(4500) });
          if (!res.ok) throw new Error("Next activity unavailable");
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.topics)) {
              const inProgress = data.topics.find((t: any) => t.status === "in_progress");
              const firstUnstarted = data.topics.find((t: any) => t.status === "not_started");
              const target = inProgress || firstUnstarted;
              if (target) {
                setNextTask({
                  title: target.name,
                  actionLabel: "Resume Topic Drills",
                  actionHref: target.slug ? `/dsa/${target.slug}` : "/dsa",
                  category: "DSA Mastery",
                });
                setLoadingTask(false);
                return;
              }
            }
          }
        } catch (apiErr) {
          console.warn("[Dashboard Next Task API note]:", apiErr);
          recommendationFailed = true;
        }
      }

      // 3. Fallback to Timetable saved state
      if (typeof window !== "undefined") {
        const savedTimetable = localStorage.getItem(`edworld_timetable_${todayKey}`);
        if (savedTimetable) {
          try {
            const timetableMap = JSON.parse(savedTimetable);
            if (!timetableMap["slot-1"]) {
              setNextTask({
                title: "Core Algorithmic Practice & Coding",
                actionLabel: "Launch IDE Drill",
                actionHref: "/dsa",
                category: "Coding & DSA",
              });
              setLoadingTask(false);
              return;
            } else if (!timetableMap["slot-2"]) {
              setNextTask({
                title: "Quantitative & Logical Aptitude",
                actionLabel: "Start Daily Drill",
                actionHref: "/daily",
                category: "Aptitude",
              });
              setLoadingTask(false);
              return;
            }
          } catch (e) {}
        }
      }

      setNextTask(null);
      if (recommendationFailed) setTaskError("Couldn’t load your recommended activity. Try again or browse courses above.");
    } catch (err: any) {
      console.error("[Dashboard Next Task Resolution Error]:", err);
      setTaskError("Could not refresh your next task. Check connection.");
    } finally {
      setLoadingTask(false);
    }
  }, [userId]);

  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("edworld_user_profile");
        if (stored) {
          const parsed = JSON.parse(stored);
          setLocalData({
            name: parsed.name || parsed.displayName,
            targetRole: parsed.targetRole,
            degree: parsed.degree || parsed.field_of_study,
            cgpa: parsed.cgpa,
            completed: parsed.onboarding_completed,
          });
        }
      }
    } catch (e) {}
    resolveNextActivity();
  }, [resolveNextActivity]);

  const handleOpenMyra = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-myra-copilot"));
    }
  };

  const avatarUrl = profile?.avatar_url || profile?.photoURL;
  const interests = (profile?.interests ?? []).map((interest) => interest.name).slice(0, 4);
  const studentName = localData.name || profile?.name || user?.name || "Student";
  const targetRole = localData.targetRole || profile?.targetRole || "Software Engineer";
  const academicStage = localData.degree || profile?.degree || profile?.careerStage || "Undergraduate";
  const rawCgpa = localData.cgpa || profile?.cgpa;
  const cgpaBadge = rawCgpa ? `${rawCgpa} CGPA` : null;
  const isOnboardingDone = localData.completed === true || profile?.onboarding_completed === true;

  return (
    <AuthGuard>
      <div className="text-slate-900 pb-8 space-y-8 sm:space-y-10">
        
        {/* Onboarding Incomplete Alert Banner */}
        {!isOnboardingDone && profile?.onboarding_completed === false && (
          <div className="p-4 sm:p-5 border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#efeeeb] flex items-center justify-center shrink-0 font-bold text-[#292825]">
                <Sparkles className="w-5 h-5 stroke-[2]" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 font-display">
                  Complete Your Student Profile
                </h4>
                <p className="text-xs text-slate-500">
                  Provide your degree, GPA, and target role so your roadmap and timetable match your goals.
                </p>
              </div>
            </div>
            <Link
              href="/onboarding"
              className="px-4 py-2 text-xs font-bold rounded-xl bg-sky-300 hover:bg-sky-400 text-slate-950 shrink-0 flex items-center gap-1.5 transition-all shadow-sm"
            >
              <span>Complete Setup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        <section className="space-y-8 sm:space-y-10" aria-label="Student workspace">
          <div className={styles.welcome}>
            <div>
              <h1 className={styles.welcomeTitle}>Hi, {studentName}!</h1>
              {interests.length > 0 && <p className="mt-2 text-sm text-slate-700">{interests.join(" · ")}</p>}
              <div className={styles.welcomeActions}>
                <Link href="/learn" className={styles.myraButton}>Browse courses <ArrowRight size={17} aria-hidden="true" /></Link>
                <button type="button" onClick={handleOpenMyra} className={[styles.quickLink, styles.heroMyra].join(" ")}>
                  <Sparkles size={17} aria-hidden="true" /> Ask Myra
                </button>
              </div>
            </div>
            <Image src={avatarUrl && /^https:\/\//i.test(avatarUrl) ? avatarUrl : "/images/myra-avatar.png"} alt="" width={88} height={88} unoptimized={Boolean(avatarUrl)} className="size-[88px] rounded-full object-cover sm:size-28 sm:justify-self-end" />
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {userId && <CourseProgress key={userId} userId={userId} />}
            <PersonalizedTimetableWidget />
          </div>

          <div className={styles.studyRow}>
            {/* NEXT TASK / UP NEXT HIGHLIGHT CARD */}
            <div className={styles.nextActivity}>
              {loadingTask ? (
                <div className="flex items-center gap-3 py-2 text-slate-500 text-xs font-medium">
                  <div className="w-4 h-4 border-2 border-[#292825] border-t-transparent rounded-full animate-spin shrink-0" />
                  <span>Finding your next task…</span>
                </div>
              ) : taskError ? (
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-rose-600 font-medium">{taskError}</span>
                  <button
                    type="button"
                    onClick={resolveNextActivity}
                    className="px-3 py-1 bg-white hover:bg-slate-100 border border-rose-200 text-rose-700 rounded-lg font-bold cursor-pointer transition-colors"
                  >
                    Retry
                  </button>
                </div>
              ) : nextTask ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white border border-neutral-200 text-[#292825]">
                        Up Next &bull; {nextTask.category}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                      {nextTask.title}
                    </h3>
                  </div>

                  <Link
                    href={nextTask.actionHref}
                    className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-sky-300 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0"
                  >
                    <span>{nextTask.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 font-display">Choose your next activity</h4>
                    </div>
                  </div>
                  <Link
                    href="/dsa"
                    className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-neutral-200 text-slate-800 font-bold shrink-0 self-start sm:self-auto transition-colors"
                  >
                    Browse DSA practice
                  </Link>
                </div>
              )}
            </div>
          </div>

          <section aria-labelledby="practice-heading">
            <h2 id="practice-heading" className={styles.sectionTitle}>Practice</h2>
            <div className={styles.featuredPractice}>
              {[
                { title: "Mock interviews", action: "Start practice", href: "/interviews", image: "/images/edworld-interview-practice.webp" },
                { title: "Daily challenge", action: "See today’s tasks", href: "/daily", image: "/images/edworld-coding-practice.webp" },
              ].map(item => (
                <Link key={item.href} href={item.href} className={styles.practiceBanner} prefetch={false}>
                  <div className={styles.practiceText}>
                    <h3>{item.title}</h3>
                    <span>{item.action} <ArrowRight size={16} aria-hidden="true" /></span>
                  </div>
                  <Image src={item.image} alt="" width={600} height={400} unoptimized
                    sizes="(min-width: 1024px) 250px, (min-width: 480px) 35vw, 120px" className={styles.practiceImage} />
                </Link>
              ))}
            </div>
          </section>

          {userId && <WeeklyMission key={userId} userId={userId} />}

          <div className="space-y-3">
            <h2 className={styles.sectionTitle}>Study tools</h2>
            <div className={styles.toolGrid}>
              {[
                { href: "/dsa", title: "DSA Practice", icon: Target },
                { href: "/student-record", title: "Student Record", icon: GraduationCap },
                { href: "/edmail", title: "EdMail", icon: Mail },
                { href: "/squads", title: "Study Squads", icon: Users },
              ].map(({ href, title, icon: Icon }) => (
                <Link key={href} href={href} className={styles.toolCard}>
                  <span className={styles.toolIcon}><Icon size={18} aria-hidden="true" /></span>
                  <span className={styles.toolLabel}>{title}</span>
                  <ArrowRight size={16} aria-hidden="true" className={styles.toolArrow} />
                </Link>
              ))}
            </div>
          </div>
        </section>

        {showUpgrade && (
          <section className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-4 text-slate-950">
            <div>
              <h2 className="text-lg font-semibold">{isPro ? "Switch to EdWorld Plus" : "Upgrade to EdWorld Pro or Plus"}</h2>
              <p className="mt-1 text-sm text-slate-600">Get more Myra questions, interview practice, and resume tools.</p>
            </div>
            <Link href="/settings/billing" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-200 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-50">
              Compare plans <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </section>
        )}
        {showUpgrade && (
          <dialog ref={upgradeDialog} aria-labelledby="upgrade-title" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-6 text-center text-slate-950 shadow-xl backdrop:bg-slate-950/40">
            <h2 id="upgrade-title" className="text-xl font-semibold">{isPro ? "Explore EdWorld Plus" : "Explore Pro and Plus"}</h2>
            <p className="mt-2 text-sm text-slate-600">Get more Myra questions, interview practice, and resume tools.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <form method="dialog"><button className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold">Not now</button></form>
              <Link href="/settings/billing" onClick={() => upgradeDialog.current?.close()} className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">Compare plans</Link>
            </div>
          </dialog>
        )}

        <DeferredDashboardSection>
        <div className="flex flex-wrap items-start gap-6 sm:gap-8">
          
          {/* LEFT 2-COLUMNS: Daily Habit, Student Progress, and Personalized Timetable */}
          <div className="min-w-0 flex-[2_1_38rem] space-y-6 sm:space-y-8">

            {/* 3. SECTION 1: LEARNING PROGRESS WIDGET */}
            <section aria-label="Student Learning Progress">
              <StudentProgressWidget onOpenMyra={handleOpenMyra} />
            </section>

          </div>

          {/* RIGHT 1-COLUMN: Continue DSA, Promotional Motivation Card, Career Path Selector */}
          <div className="min-w-0 flex-[1_1_20rem] space-y-6 sm:space-y-8">
            {/* 7. CAREER PATH SELECTION WIDGET */}
            <section aria-label="Career Path Selection">
              <CareerPathSelectorWidget />
            </section>
          </div>

        </div>

        </DeferredDashboardSection>

        <DeferredDashboardSection>
        <section className="space-y-5 border-t border-blue-100 pt-6" aria-label="Opportunities">
          <div>
            <h2 className="text-xl font-semibold text-slate-950">Opportunities</h2>
          </div>
          <nav aria-label="Browse opportunities" className="grid grid-cols-2 gap-2 text-sm font-semibold text-blue-800 sm:grid-cols-4">
            <Link href="/jobs" className="inline-flex min-h-11 items-center rounded-lg border border-blue-100 px-3 hover:bg-blue-50">Jobs</Link>
            <Link href="/internships" className="inline-flex min-h-11 items-center rounded-lg border border-blue-100 px-3 hover:bg-blue-50">Internships</Link>
            <Link href="/hackathons" className="inline-flex min-h-11 items-center rounded-lg border border-blue-100 px-3 hover:bg-blue-50">Hackathons</Link>
            <Link href="/profile/applied" className="inline-flex min-h-11 items-center rounded-lg bg-sky-300 px-3 text-slate-950 hover:bg-sky-400">My applications</Link>
          </nav>
        </section>
        </DeferredDashboardSection>
      </div>
    </AuthGuard>
  );
}
