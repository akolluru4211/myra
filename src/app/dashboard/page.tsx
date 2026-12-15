"use client";

import EdThonSpotlight from "@/components/EdThonSpotlight";

export const dynamic = "force-dynamic";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import DailyReview from "@/components/dashboard/DailyReview";
import Image from "next/image";
import { Sparkles, ArrowRight } from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import { useAuth } from "@/lib/auth-context";

// Core Dashboard Components
import PersonalizedTimetableWidget from "@/components/dashboard/PersonalizedTimetableWidget";
import CareerPathSelectorWidget from "@/components/dashboard/CareerPathSelectorWidget";
import QrConnectScanner from "@/components/network/QrConnectScanner";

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
  const [applyNextStep, setApplyNextStep] = useState<{ label: string; href: string; detail: string }>({
    label: "Add evidence",
    href: "/career/evidence",
    detail: "Add a project to your portfolio.",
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
            detail: course.title + " · " + course.progress.completedLessons + "/" + course.progress.totalLessons + " lessons",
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

          const proof = Array.isArray(evidenceData?.evidence) && evidenceData.evidence.find((item: { id: string; edbuild_group_id?: string; individual_contribution?: string }) => item.id && item.edbuild_group_id && item.individual_contribution?.trim());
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
              href: proof ? "/interviews?evidence=" + encodeURIComponent(proof.id) : "/interviews",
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
                setNextTask({
                  title: target.name,
                  description: target.explainer_concept || "Master algorithmic data structures & solve curated interview challenges.",
                  actionLabel: "Continue practice",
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
    let saved = null;
    try { saved = user?.uid ? localStorage.getItem("edworld_dashboard_goal_" + user.uid) : null; } catch {}
    setDashboardGoal(saved === "build" || saved === "learn" || saved === "apply" ? saved : null);
  }, [user?.uid]);

  const handleOpenMyra = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-myra-copilot"));
    }
  };

  const studentName = localData.name || profile?.name || user?.name || "Student";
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
      <div className="study-home">
      <section aria-labelledby="dashboard-heading" className="mt-4 mb-4 border-b border-[#e7bf61]/25 pb-5 sm:pb-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:gap-6">
          <div className="min-w-0">
            <h1 id="dashboard-heading" className="break-words text-2xl font-bold tracking-tight text-[#fae3a3] sm:text-3xl lg:text-4xl">
              Hi, {studentName}
            </h1>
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
            className="h-auto w-14 rounded-xl sm:w-16"
          />
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,32rem)_auto] sm:items-end sm:justify-start">
          <div className="min-w-0">
            <label htmlFor="dashboard-goal" className="block text-sm font-medium text-[#f3d58e]">Current goal</label>
            <select id="dashboard-goal" value={currentGoal} onChange={event => {
              const goal = event.currentTarget.value as "build" | "learn" | "apply";
              setDashboardGoal(goal);
              try { if (user?.uid) localStorage.setItem("edworld_dashboard_goal_" + user.uid, goal); } catch {}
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
        {user?.uid && <DailyReview key={user.uid} uid={user.uid} goal={currentGoal} step={nextStep} />}
      </section>
      {taskError && <button className="underline" onClick={resolveNextActivity}>{taskError} Try again</button>}
      {loadingTask && <span role="status" className="sr-only">Updating study plan</span>}
      {!isOnboardingDone && <Link className="inline-flex items-center underline" href="/onboarding">Finish your profile</Link>}
      <div className="study-columns">
        <PersonalizedTimetableWidget />
        <div className="study-links">
          {activeProject && <section>
            <h2>Team project</h2>
            <Link href={"/edbuild/"+activeProject.id}>{activeProject.name} <ArrowRight size={18}/></Link>
            <p className="capitalize">{activeProject.status.toLowerCase().replaceAll("_"," ")}{activeProject.totalMilestones>0 && " · "+activeProject.completedMilestones+"/"+activeProject.totalMilestones+" milestones"}</p>
            {currentGoal!=="build" && activeProject.nextMilestone && <p>{activeProject.nextMilestone}</p>}
          </section>}
          {courseStep && currentGoal!=="learn" && <Link href={courseStep.href}>{courseStep.detail} <ArrowRight size={18}/></Link>}
          <section>
            <h2>Shortcuts</h2>
            <nav aria-label="Quick links">
              <Link href="/dsa">DSA practice</Link>
              <Link href="/daily">Daily challenge</Link>
              <Link href="/ed-thon">EdThon</Link>
              <Link href="/events">Events</Link>
              <Link href="/profile/applied">Applications</Link>
              <Link href="/profile#connect-qr">My QR pass</Link>
            </nav>
          </section>
        </div>
      </div>
      <EdThonSpotlight popup/>
      <details className="study-more"><summary>Career path</summary><CareerPathSelectorWidget /></details>
      <details className="study-more"><summary>Scan a student QR code</summary><QrConnectScanner /></details>
      </div>
    </AuthGuard>
  );
}
