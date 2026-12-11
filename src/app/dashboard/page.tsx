"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Sparkles,
  Mail,
  GraduationCap,
  ArrowRight,
  Flame,
  Target,
  Calendar,
  Compass,
  Lock,
  ShieldCheck,
  Clock,
  Plus,
  Users,
  GitBranch,
  Trophy,
  CheckCircle2,
  Hammer,
  BookOpen,
  Briefcase,
  FolderGit2,
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import { useAuth } from "@/lib/auth-context";
import EdworldCompeteHub from "@/components/dashboard/EdworldCompeteHub";

// Core Dashboard Components
import StudentProgressWidget from "@/components/dashboard/StudentProgressWidget";
import PersonalizedTimetableWidget from "@/components/dashboard/PersonalizedTimetableWidget";
import CareerPathSelectorWidget from "@/components/dashboard/CareerPathSelectorWidget";
import ContinueDsaWidget from "@/components/dashboard/ContinueDsaWidget";
import DailyHabitHeroCard from "@/components/dashboard/DailyHabitHeroCard";
import PromotionalMotivationCard from "@/components/dashboard/PromotionalMotivationCard";
import FeaturedEventsCarousel from "@/components/dashboard/FeaturedEventsCarousel";
import QrConnectScanner from "@/components/network/QrConnectScanner";
import MobileGrowthHub from "@/components/dashboard/MobileGrowthHub";

export default function DashboardPage() {
  const { user, profile } = useAuth();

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
    description: string;
    actionLabel: string;
    actionHref: string;
    category: string;
    source: "dsa" | "habit" | "timetable" | "empty";
  } | null>(null);

  const [loadingTask, setLoadingTask] = useState<boolean>(true);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [dashboardGoal, setDashboardGoal] = useState<"build" | "learn" | "apply" | null>(null);
  const [courseStep, setCourseStep] = useState<{ label: string; href: string; detail: string } | null>(null);
  const [activeProject, setActiveProject] = useState<{
    id: string;
    name: string;
    status: string;
    nextMilestone: string | null;
    completedMilestones: number;
    totalMilestones: number;
  } | null>(null);
  const [learnNextStep, setLearnNextStep] = useState<{ label: string; href: string; detail: string }>({
    label: "Start DSA & Courses",
    href: "/dsa",
    detail: "Practice core algorithms or take a structured masterclass.",
  });
  const [applyNextStep, setApplyNextStep] = useState<{ label: string; href: string; detail: string }>({
    label: "Build Proof of Skill",
    href: "/career/evidence",
    detail: "Turn projects into portfolio evidence, tailored résumés, and interview prep.",
  });

  const resolveNextActivity = async () => {
    setLoadingTask(true);
    setTaskError(null);
    try {
      const todayKey = new Date().toISOString().split("T")[0];

      // Fetch active EdBuild project + career evidence in parallel when user is signed in
      if (user?.uid) {
        Promise.all([
          fetch("/api/edbuild/groups").then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`/api/career/evidence?userId=${user.uid}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch("/api/edlearn/catalog").then(r => r.ok ? r.json() : null).catch(() => null),
          fetch("/api/career/applications").then(r => r.ok ? r.json() : null).catch(() => null),
        ]).then(([edbuildData, evidenceData, catalog, applications]) => {
          const course = catalog?.progressAvailable && Array.isArray(catalog.courses)
            ? catalog.courses.find((item: { progress: { completedLessons: number; totalLessons: number; currentLessonId?: string } }) =>
              item.progress.completedLessons > 0 && item.progress.completedLessons < item.progress.totalLessons && item.progress.currentLessonId)
            : null;
          setCourseStep(course ? {
            label: "Continue lesson",
            href: "/learn/" + encodeURIComponent(course.slug) + "/" + encodeURIComponent(course.progress.currentLessonId),
            detail: course.title,
          } : null);
          if (edbuildData?.success && Array.isArray(edbuildData.myGroups) && edbuildData.myGroups.length > 0) {
            const g = edbuildData.myGroups.find((group: { status: string }) => group.status !== "APPROVED") || edbuildData.myGroups[0];
            const milestones = Array.isArray(g.milestones) ? g.milestones : [];
            const doneCount = milestones.filter((m: any) => m.completed).length;
            const nextMs = milestones.find((m: any) => !m.completed);
            setActiveProject({
              id: g.id,
              name: g.name,
              status: g.status,
              nextMilestone: g.status === "REJECTED" ? "Address reviewer feedback and resubmit" : nextMs ? nextMs.title : g.status === "PENDING_REVIEW" ? "Awaiting Mentor Review" : g.status === "APPROVED" ? "Completed & Approved" : "Submit Repository & Demo",
              completedMilestones: doneCount,
              totalMilestones: milestones.length,
            });
          } else {
            setActiveProject(null);
          }

          const evCount = Array.isArray(evidenceData?.evidence) ? evidenceData.evidence.length : 0;
          const datedActions = Array.isArray(applications?.applications)
            ? applications.applications.filter((item: { status?: string; next_action_date?: string }) =>
                item.next_action_date && Number.isFinite(Date.parse(item.next_action_date)) &&
                !["accepted", "offer", "rejected", "withdrawn", "closed"].includes(item.status || ""))
              .sort((a: { next_action_date: string }, b: { next_action_date: string }) => Date.parse(a.next_action_date) - Date.parse(b.next_action_date))
            : [];
          if (datedActions[0]) {
            const next = datedActions[0];
            setApplyNextStep({
              label: next.next_action_label || "Follow up on application",
              href: "/career/applications",
              detail: [next.job_title, next.company_name, String(next.next_action_date).slice(0, 10)].filter(Boolean).join(" · "),
            });
          } else if (evCount === 0) {
            setApplyNextStep({
              label: "Add Project Evidence",
              href: "/career/evidence",
              detail: "Document your work privately first, then preview for your portfolio or résumé.",
            });
          } else {
            setApplyNextStep({
              label: "Practice Project Interview",
              href: "/interviews",
              detail: `${evCount} evidence item${evCount > 1 ? "s" : ""} saved — tailor a résumé or practice explaining your work.`,
            });
          }
        });
      }
      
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
                description: `Pending daily habit activity in ${pendingTasks[0].category}. Complete to extend your study streak.`,
                actionLabel: pendingTasks[0].label,
                actionHref: pendingTasks[0].href,
                category: pendingTasks[0].category,
                source: "habit",
              });
              setLoadingTask(false);
              return;
            }
          } catch (e) {}
        }
      }

      // 2. Query DSA progress API if student has active session
      if (user?.uid) {
        try {
          const res = await fetch(`/api/dsa/topics?userId=${user.uid}`);
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.topics)) {
              const inProgress = data.topics.find((t: any) => t.status === "in_progress");
              const firstUnstarted = data.topics.find((t: any) => t.status === "not_started");
              const target = inProgress || firstUnstarted;
              if (target) {
                setLearnNextStep({
                  label: `Resume ${target.name}`,
                  href: target.slug ? `/dsa/${target.slug}` : "/dsa",
                  detail: target.explainer_concept || "Continue your active algorithmic skill track.",
                });
                setNextTask({
                  title: target.name,
                  description: target.explainer_concept || "Master algorithmic data structures & solve curated interview challenges.",
                  actionLabel: "Resume Topic Drills",
                  actionHref: target.slug ? `/dsa/${target.slug}` : "/dsa",
                  category: "DSA Mastery",
                  source: "dsa",
                });
                setLoadingTask(false);
                return;
              }
            }
          }
        } catch (apiErr) {
          console.warn("[Dashboard Next Task API note]:", apiErr);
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
                description: "Morning focus block for Data Structures & Algorithms problem solving.",
                actionLabel: "Launch IDE Drill",
                actionHref: "/dsa",
                category: "Coding & DSA",
                source: "timetable",
              });
              setLoadingTask(false);
              return;
            } else if (!timetableMap["slot-2"]) {
              setNextTask({
                title: "Quantitative & Logical Aptitude",
                description: "Timed multiple-choice problems to build speed and accuracy.",
                actionLabel: "Start Daily Drill",
                actionHref: "/daily",
                category: "Aptitude",
                source: "timetable",
              });
              setLoadingTask(false);
              return;
            }
          } catch (e) {}
        }
      }

      // 4. Default clean state when all current activities are complete or empty
      setNextTask(null);
    } catch (err: any) {
      console.error("[Dashboard Next Task Resolution Error]:", err);
      setTaskError("Could not refresh your next task. Check connection.");
    } finally {
      setLoadingTask(false);
    }
  };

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
  }, [user?.uid]);

  useEffect(() => {
    const saved = user?.uid ? localStorage.getItem("edworld_dashboard_goal_" + user.uid) : null;
    setDashboardGoal(saved === "build" || saved === "learn" || saved === "apply" ? saved : null);
  }, [user?.uid]);

  const handleOpenMyra = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-myra-copilot"));
    }
  };

  const studentName = localData.name || profile?.name || user?.name || "Student";
  const targetRole = localData.targetRole || profile?.targetRole || "Software Engineer";
  const academicStage = localData.degree || profile?.degree || profile?.careerStage || "Undergraduate";
  const rawCgpa = localData.cgpa || profile?.cgpa;
  const cgpaBadge = rawCgpa ? `${rawCgpa} CGPA` : null;
  const isOnboardingDone = localData.completed === true || profile?.onboarding_completed === true;

  const currentGoal = dashboardGoal ?? (activeProject && activeProject.status !== "APPROVED" ? "build" : "learn");
  const nextStep = currentGoal === "build"
    ? activeProject && activeProject.status !== "APPROVED"
      ? { label: "Open project", href: "/edbuild/" + activeProject.id, detail: activeProject.name + " · " + (activeProject.nextMilestone || "Review milestones") }
      : { label: "Choose a project brief", href: "/edbuild/teams", detail: "Find a brief and start or join a team." }
    : currentGoal === "apply" ? applyNextStep : courseStep ?? (nextTask && nextTask.source !== "empty"
      ? { label: nextTask.actionLabel, href: nextTask.actionHref, detail: nextTask.title }
      : { label: "Browse courses", href: "/learn", detail: "Choose a course to start learning." });

  return (
    <AuthGuard>
      <section aria-labelledby="dashboard-heading" className="mb-6 border-b border-[#e7bf61]/25 pb-5 sm:pb-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:gap-6">
          <div className="min-w-0">
            <h1 id="dashboard-heading" className="break-words text-2xl font-bold tracking-tight text-[#fae3a3] sm:text-3xl lg:text-4xl">
              Hi, {studentName}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-[#c2a878] sm:text-base">Pick a goal and take your next step.</p>
            <button type="button" onClick={handleOpenMyra} className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#f3d58e] hover:underline">
              <Sparkles className="size-4" aria-hidden="true" /> Ask Myra
            </button>
          </div>
          <Image
            src="/images/myra-dashboard.jpg"
            alt=""
            width={480}
            height={480}
            unoptimized
            className="h-auto w-20 rounded-xl sm:w-28 lg:w-36"
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0">
            <label htmlFor="dashboard-goal" className="block text-sm font-medium text-[#f3d58e]">Current goal</label>
            <select id="dashboard-goal" value={currentGoal} onChange={event => {
              const goal = event.currentTarget.value as "build" | "learn" | "apply";
              setDashboardGoal(goal);
              if (user?.uid) localStorage.setItem("edworld_dashboard_goal_" + user.uid, goal);
            }} className="mt-1 min-h-11 w-full max-w-full rounded-lg border border-[#e7bf61]/40 bg-[#151515] px-3 text-sm text-[#fae3a3] sm:w-auto">
              <option value="build">Build a project</option>
              <option value="learn">Learn a skill</option>
              <option value="apply">Prepare to apply</option>
            </select>
            <p className="mt-2 break-words text-sm leading-relaxed text-[#c2a878]">{nextStep.detail}</p>
          </div>
          <Link href={nextStep.href} className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-center text-sm font-semibold">
            {nextStep.label}<ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
      <div className="md:hidden min-h-screen w-full max-w-full overflow-x-hidden bg-[#0a0a0a] text-[#f3d58e] font-sans pb-10 space-y-5 animate-in fade-in duration-200">
        <Link href="/profile#connect-qr" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#fae3a3] hover:underline">
          My QR Pass
        </Link>

        {/* Mobile Quick Buttons: Courses & Events */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/learn"
            className="rounded-2xl border border-[#e7bf61]/40 bg-[#151515] hover:bg-[#1f1b13] px-4 py-3 flex items-center justify-between text-xs font-extrabold text-[#fae3a3]"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#e7bf61]" />
              <span>Courses</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#e7bf61]" />
          </Link>
          <Link
            href="/events"
            className="rounded-2xl border border-[#e7bf61]/40 bg-[#151515] hover:bg-[#1f1b13] px-4 py-3 flex items-center justify-between text-xs font-extrabold text-[#fae3a3]"
          >
            <span className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#e7bf61]" />
              <span>Events</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#e7bf61]" />
          </Link>
        </div>

        {/* Growth Analytics */}
        <section aria-label="Growth Analytics" className="space-y-4">
          <StudentProgressWidget onOpenMyra={handleOpenMyra} />
        </section>

        {/* Networking QR Scanner */}
        <section aria-label="Networking QR Scanner">
          <QrConnectScanner />
        </section>

        {/* Learning Courses, Applied Jobs, Registered Teams/Events & Payment Check */}
        <section aria-label="Courses, Applications, Registrations and Payment">
          <MobileGrowthHub />
        </section>
      </div>

      {/* DESKTOP VIEW */}
      <div className="hidden md:block min-h-screen bg-[#0a0a0a] text-[#f3d58e] font-sans pb-12 space-y-6 sm:space-y-8 animate-in fade-in duration-200">
        
        {/* Onboarding Incomplete Alert Banner */}
        {!isOnboardingDone && profile?.onboarding_completed === false && (
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#DBEAFE] flex items-center justify-center shrink-0 font-bold text-[#2563EB]">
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
              className="px-4 py-2 text-xs font-bold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white shrink-0 flex items-center gap-1.5 transition-all shadow-sm"
            >
              <span>Complete Setup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        <section aria-label="Dashboard goals" className="space-y-4">
          {/* THREE CLEAR STARTING POINTS + ACTIVE PROJECT CARD */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* 1. Build a project */}
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-black text-white flex items-center justify-center shrink-0">
                    <Hammer className="w-5 h-5" />
                  </div>
                  {activeProject ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-[#2563EB] border border-blue-200">
                      {activeProject.status.replace("_", " ")}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600">
                      Proof of Skill
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 font-display">
                    {activeProject ? activeProject.name : "Build a project"}
                  </h3>
                  {activeProject ? (
                    <div className="mt-1.5 space-y-1">
                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Next milestone:</span>{" "}
                        {activeProject.nextMilestone || "Set milestones & submit demo"}
                      </p>
                      {activeProject.totalMilestones > 0 && (
                        <p className="text-[11px] font-mono text-slate-500">
                          {activeProject.completedMilestones}/{activeProject.totalMilestones} milestones completed
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Pick a guided brief, join or form a squad in EdBuild, complete milestones, and submit a live demo.
                    </p>
                  )}
                </div>
              </div>
              <Link
                href={activeProject ? `/edbuild/${activeProject.id}` : "/edbuild/teams"}
                className="inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-colors"
              >
                <span>{activeProject ? "Open Active Project" : "Choose a Brief & Team"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 2. Learn a skill */}
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-emerald-300 transition-colors">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Skill Track
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 font-display">Learn a skill</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {learnNextStep.detail}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <Link
                  href={learnNextStep.href}
                  className="flex-1 min-w-0 inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <span className="truncate">{learnNextStep.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
                <Link
                  href="/learn"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shrink-0"
                >
                  Courses
                </Link>
              </div>
            </div>

            {/* 3. Prepare to apply */}
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Career &amp; Jobs
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 font-display">Prepare to apply</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {applyNextStep.detail}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={applyNextStep.href}
                  className="flex-1 inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors"
                >
                  <span className="truncate">{applyNextStep.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
                <Link
                  href="/resumes"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shrink-0"
                >
                  Résumé
                </Link>
              </div>
            </div>
          </div>

          {/* NEXT TASK / UP NEXT HIGHLIGHT CARD */}
          <div className="rounded-3xl border border-blue-100 bg-[#EFF6FF] p-5 sm:p-6 transition-all shadow-xs">
            {loadingTask ? (
              <div className="flex items-center gap-3 py-2 text-slate-500 text-xs font-medium">
                <div className="w-4 h-4 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin shrink-0" />
                <span>Checking your next recommended task...</span>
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
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white border border-blue-200 text-[#2563EB]">
                      Up Next &bull; {nextTask.category}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">Recommended Activity</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                    {nextTask.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
                    {nextTask.description}
                  </p>
                </div>

                <Link
                  href={nextTask.actionHref}
                  className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0"
                >
                  <span>{nextTask.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-blue-200 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 font-display">You&apos;re All Caught Up!</h4>
                    <p className="text-slate-500 text-[11px]">No pending activities. Start a new topic or practice interview below.</p>
                  </div>
                </div>
                <Link
                  href="/dsa"
                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-800 font-bold shrink-0 self-start sm:self-auto transition-colors"
                >
                  Browse Problem Arena →
                </Link>
              </div>
            )}
          </div>

          {/* COMPACT TOOL SHORTCUTS (Clear, Non-Duplicative Navigation) */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1 select-none">
              Shortcuts:
            </span>
            <Link
              href="/learn"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Courses</span>
            </Link>
            <Link
              href="/events"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Events</span>
            </Link>
            <Link
              href="/dsa"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <span>DSA Practice</span>
            </Link>
            <Link
              href="/interviews"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <span>Mock Interviews</span>
            </Link>
            <Link
              href="/daily"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <span>Daily Challenge</span>
            </Link>
            <Link
              href="/edmail"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>EdMail</span>
            </Link>
            <Link
              href="/student-record"
              className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-100 border border-blue-200 text-slate-700 transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
            >
              <GraduationCap className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Student Record</span>
            </Link>
          </div>

          {/* SLIDING UPCOMING EVENTS BANNER STRIP (16:9 ratio, responsive) */}
          <div className="pt-2">
            <FeaturedEventsCarousel userId={user?.uid} />
          </div>

          {/* TOP ROW OF 4 SQUIRCLE FEATURE CARDS (Equalized Height & Cohesive Cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            {/* Card 1: Practice Problems / DSA Arena */}
            <Link
              href="/dsa"
              className="bg-white hover:border-indigo-100/80 border border-blue-100 rounded-3xl p-5 transition-all flex flex-col justify-between min-h-[168px] group shadow-xs cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Practice
                </span>
                <div className="w-8 h-8 rounded-2xl bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center transition-transform group-hover:scale-110">
                  <Target className="w-4 h-4" />
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black font-display text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  Problem Arena
                </h3>
                <p className="text-xs text-slate-500 line-clamp-2">
                  1,000+ curated algorithmic problems calibrated for top tech placements.
                </p>
              </div>
            </Link>

            {/* Card 2: Daily Habit Loop */}
            <Link
              href="/daily"
              className="bg-white hover:border-indigo-100/80 border border-blue-100 rounded-3xl p-5 transition-all flex flex-col justify-between min-h-[168px] group shadow-xs cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Habit Loop
                </span>
                <div className="w-8 h-8 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center transition-transform group-hover:scale-110">
                  <Flame className="w-4 h-4 fill-[#2563EB]" />
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black font-display text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  Daily Habit Loop
                </h3>
                <p className="text-xs text-slate-500 line-clamp-2">
                  1 DSA + 3 Aptitude + 1 Interview. 4-day streak active (+250 XP bonus pool).
                </p>
              </div>
            </Link>

            {/* Card 3: Synced Profiles */}
            <Link
              href="/profile"
              className="bg-white hover:border-indigo-100/80 border border-blue-100 rounded-3xl p-5 transition-all flex flex-col justify-between min-h-[168px] group shadow-xs cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Sync &amp; Proof
                </span>
                <div className="w-8 h-8 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center border border-emerald-200/60 transition-transform group-hover:scale-110">
                  <GitBranch className="w-4 h-4" />
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black font-display text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  Synced Profiles
                </h3>
                <p className="text-xs text-slate-500 line-clamp-2">
                  GitHub repos &amp; LeetCode solved problems automatically verified on your digital student card.
                </p>
              </div>
            </Link>

            {/* Card 4: Study Squads */}
            <Link
              href="/squads"
              className="bg-white hover:border-indigo-100/80 border border-blue-100 rounded-3xl p-5 transition-all flex flex-col justify-between min-h-[168px] group shadow-xs cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Peer Velocity
                </span>
                <div className="w-8 h-8 rounded-2xl bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center transition-transform group-hover:scale-110">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black font-display text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  Study Squads
                </h3>
                <p className="text-xs text-slate-500 line-clamp-2">
                  Collaborate in 6-student study groups. Group streaks and shared weekly leaderboard ranking.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* 1.4 WHERE EDWORLD COMPETES HUB */}
        <EdworldCompeteHub />

        {/* 1.5 DEEP WORK FOCUS LOCK STRIP */}
        <section className="p-6 rounded-3xl bg-white border border-blue-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5 text-slate-900">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#DBEAFE] text-[#4338CA]">
                Focus Mode
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold text-slate-400 bg-slate-100">
                ZERO DISTRACTION
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 font-display">
              Lock In for a Distraction-Free Study Session
            </h3>
            <p className="text-xs text-slate-500 font-normal leading-relaxed">
              Restrict distracting websites and apps until your study timer completes to build deep algorithmic practice.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <Link
              href="/focus"
              className="px-5 py-2.5 text-xs sm:text-sm font-bold rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center gap-2 cursor-pointer shadow-md shadow-indigo-500/20 transition-all active:scale-95"
            >
              <Lock className="w-4 h-4 text-white" />
              <span>Launch Focus Studio</span>
              <ArrowRight className="w-3.5 h-3.5 text-white" />
            </Link>
          </div>
        </section>

        {/* CHUNKED MODULAR 3-COLUMN GRID HOUSING THE WIDGETS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-start">
          
          {/* LEFT 2-COLUMNS: Daily Habit, Student Progress, and Personalized Timetable */}
          <div className="lg:col-span-2 space-y-6 sm:space-y-8">
            {/* 2. DAILY HABIT LOOP HERO CARD */}
            <section aria-label="Daily Habit Loop">
              <DailyHabitHeroCard userId={user?.uid} />
            </section>

            {/* 3. SECTION 1: LEARNING PROGRESS WIDGET */}
            <section aria-label="Student Learning Progress">
              <StudentProgressWidget onOpenMyra={handleOpenMyra} />
            </section>

            {/* 4. SECTION 2: TIMETABLE & HORIZONTAL DATE SCROLLER */}
            <section aria-label="Personalized Daily and Weekly Timetable">
              <PersonalizedTimetableWidget />
            </section>
          </div>

          {/* RIGHT 1-COLUMN: Continue DSA, Promotional Motivation Card, Career Path Selector */}
          <div className="lg:col-span-1 space-y-6 sm:space-y-8">
            {/* 5. CONTINUE DSA WIDGET */}
            <section aria-label="Continue DSA Practice" data-section="continue_dsa">
              <ContinueDsaWidget userId={user?.uid} />
            </section>

            {/* 6. PROMOTIONAL MOTIVATION CARD */}
            <section aria-label="Community Placement Motivation">
              <PromotionalMotivationCard />
            </section>

            {/* 7. CAREER PATH SELECTION WIDGET */}
            <section aria-label="Career Path Selection">
              <CareerPathSelectorWidget />
            </section>
          </div>

        </div>

      </div>
    </AuthGuard>
  );
}
