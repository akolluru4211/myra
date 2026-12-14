"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Mic, Video, Code2, MessageSquare, Play, History, BarChart3,
  Target, FileText, Briefcase, ShieldCheck, Trash2, Loader2, AlertCircle, CheckCircle2
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

const CATEGORIES = [
  "Technical Interview",
  "HR Interview",
  "Behavioral Interview",
  "Coding Interview",
  "System Design Interview",
  "Internship Interview",
  "Campus Placement Interview",
  "Startup Founder Interview",
  "Managerial Interview",
];

const ROLES = [
  "Software Engineer",
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "AI/ML Engineer",
  "Data Scientist",
  "Cybersecurity Analyst",
  "SOC Analyst",
  "Cloud Engineer",
  "DevOps Engineer",
  "Product Manager",
  "UI/UX Designer",
];

const PERSONAS = [
  "Technical Lead",
  "HR Recruiter",
  "Engineering Manager",
  "Senior Developer",
  "Startup Founder",
];

const DURATIONS = [5, 10, 15, 30, 45, 60];

interface SessionSummary {
  id: string;
  category: string;
  target_role: string;
  mode: string;
  duration_minutes: number;
  persona: string;
  status: string;
  overall_score: number | null;
  answer_count: number;
  created_at: string;
}

interface RoadmapSummary {
  id: string;
  session_id: string | null;
  horizon_days: number;
  target_role: string;
  title: string;
  progress_pct: number;
  tasks: { day: number; topic: string; completed: boolean }[];
}

export default function InterviewsDashboardPage() {
  return (
    <AuthGuard>
      <InterviewsDashboardContent />
    </AuthGuard>
  );
}

function InterviewsDashboardContent() {
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [analytics, setAnalytics] = useState({ total_sessions: 0, completed_sessions: 0, avg_score: null as number | null });
  const [roadmaps, setRoadmaps] = useState<RoadmapSummary[]>([]);
  const [resumes, setResumes] = useState<{ id: string; title: string; target_role: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Configuration form
  const [targetRole, setTargetRole] = useState(ROLES[0]);
  const [experienceLevel, setExperienceLevel] = useState("Fresher / Entry");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [difficultyLevel, setDifficultyLevel] = useState(1);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [preferredLanguage, setPreferredLanguage] = useState("English");
  const [mode, setMode] = useState<"text" | "voice" | "video" | "coding">("text");
  const [targetCompany, setTargetCompany] = useState("");
  const [persona, setPersona] = useState(PERSONAS[0]);
  const [resumeId, setResumeId] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [projectTitle, setProjectTitle] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const title = params.get("title")?.trim().replace(/\s+/g, " ").slice(0, 160);
    if (params.get("context") === "project" && title) {
      const contribution = params.get("contribution")?.trim().slice(0, 200);
      setProjectTitle(title);
      setJobDescription(current => current || [
        "Project interview practice: " + title,
        contribution ? "My contribution: " + contribution : "",
        "Ask what I built, what was difficult, and how I verified the result.",
      ].filter(Boolean).join("\n"));
      setCategory("Behavioral Interview");
      return;
    }
    const evidenceId = params.get("evidence");
    if (!evidenceId) return;
    const controller = new AbortController();
    fetch("/api/career/evidence", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        const item = data?.evidence?.find((record: { id: string }) => record.id === evidenceId);
        if (!item?.individual_contribution || controller.signal.aborted) return;
        const context = "Project interview practice: " + item.title + "\nMy contribution: " +
          item.individual_contribution + "\nAsk what I built, what was difficult, and how I verified the result.";
        setProjectTitle(item.title);
        setJobDescription(current => current || context);
        setCategory("Behavioral Interview");
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Consent modal for Voice/Video
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [histRes, resListRes] = await Promise.all([
        fetch("/api/interview/history", { credentials: "include" }),
        fetch("/api/resume", { credentials: "include" }),
      ]);
      const histJson = await histRes.json();
      if (!histRes.ok) throw new Error(histJson.error || "Failed to load interview history");
      setSessions(histJson.sessions || []);
      setAnalytics(histJson.analytics || { total_sessions: 0, completed_sessions: 0, avg_score: null as number | null });
      setRoadmaps(histJson.roadmaps || []);
      if (resListRes.ok) {
        const resJson = await resListRes.json();
        setResumes(resJson.resumes || []);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load interview dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const createAndLaunch = async (withConsent: boolean) => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/interview/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          targetRole,
          experienceLevel,
          category,
          difficultyLevel,
          durationMinutes,
          preferredLanguage,
          mode,
          targetCompany,
          persona,
          resumeId: resumeId || null,
          jobDescription,
          voiceVideoConsent: withConsent,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || json.error || "Failed to create session");
      router.push(`/interviews/session/${json.session.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to start interview");
    } finally {
      setCreating(false);
      setShowConsentModal(false);
    }
  };

  const handleStartClick = (e: React.FormEvent) => {
    e.preventDefault();
    if ((mode === "voice" || mode === "video") && !consentChecked) {
      setShowConsentModal(true);
      return;
    }
    createAndLaunch(mode === "voice" || mode === "video");
  };

  const handleDeleteSession = async (id: string) => {
    if (!confirm("Delete this interview session?")) return;
    const res = await fetch(`/api/interview/${id}`, { method: "DELETE", credentials: "include" });
    if (res.ok) loadData();
  };

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-black">AI Mock Interview Studio</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Practice role-specific, resume-grounded, and coding interviews with evidence-based feedback.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/resumes" className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              ATS Resume Studio
            </Link>
            <Link href="/projects" className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              Project Studio
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Analytics Strip (real DB records only) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" /> Total Sessions
            </div>
            <div className="text-2xl font-bold text-black mt-1">{analytics.total_sessions}</div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Completed Interviews
            </div>
            <div className="text-2xl font-bold text-black mt-1">{analytics.completed_sessions}</div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-emerald-600" /> Average scored interview
            </div>
            <div className="text-2xl font-bold text-black mt-1">{analytics.avg_score == null ? "—" : Number(analytics.avg_score) + "%"}</div>
          </div>
        </div>

        {/* Quick Practice Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => { setCategory("Technical Interview"); setMode("text"); }}
            className="p-4 text-left rounded-xl border border-slate-200 hover:border-emerald-600 transition-colors"
          >
            <div className="font-bold text-sm text-black flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-600" /> Practice by Role
            </div>
            <p className="text-xs text-slate-600 mt-1">Adaptive technical &amp; behavioral rounds tailored to your target role.</p>
          </button>
          <button
            type="button"
            onClick={() => { setCategory("Internship Interview"); if (resumes[0]) setResumeId(resumes[0].id); }}
            className="p-4 text-left rounded-xl border border-slate-200 hover:border-emerald-600 transition-colors"
          >
            <div className="font-bold text-sm text-black flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" /> Resume-Based Interview
            </div>
            <p className="text-xs text-slate-600 mt-1">Deep-dive questions grounded strictly in your ATS Resume Studio projects.</p>
          </button>
          <button
            type="button"
            onClick={() => { setCategory("Coding Interview"); setMode("coding"); }}
            className="p-4 text-left rounded-xl border border-slate-200 hover:border-emerald-600 transition-colors"
          >
            <div className="font-bold text-sm text-black flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-600" /> Coding &amp; JD Round
            </div>
            <p className="text-xs text-slate-600 mt-1">Sandboxed code execution workspace or job-description aligned prep.</p>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Configuration Form */}
          <form onSubmit={handleStartClick} className="lg:col-span-2 border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-black">Configure Mock Interview</h2>
                {projectTitle && <p className="mt-1 break-words text-sm text-ink-muted">Practicing: {projectTitle}</p>}
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
                AI Simulation (Practice Only)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Role</label>
                <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Experience Level</label>
                <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option>Fresher / Entry</option>
                  <option>Intern</option>
                  <option>1-3 Years</option>
                  <option>3+ Years</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">AI Interviewer Persona</label>
                <select value={persona} onChange={(e) => setPersona(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {PERSONAS.map((p) => <option key={p} value={p}>{p} (AI Simulation)</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Difficulty</label>
                <select value={difficultyLevel} onChange={(e) => setDifficultyLevel(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value={0}>Beginner / Warmup</option>
                  <option value={1}>Standard / Intermediate</option>
                  <option value={2}>Hard / Bar Raiser</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration</label>
                <select value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Interview Mode</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: "text", label: "Text", icon: MessageSquare },
                    { id: "voice", label: "Voice", icon: Mic },
                    { id: "video", label: "Video", icon: Video },
                    { id: "coding", label: "Coding", icon: Code2 },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium border ${
                        mode === m.id ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-black border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Resume (Optional)</label>
                <select value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="">None</option>
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Language</label>
                <input value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Company (Optional)</label>
                <input value={targetCompany} onChange={(e) => setTargetCompany(e.target.value)} placeholder="e.g. Stripe" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Job Description (Optional)</label>
              <textarea
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste a job description to tailor interview questions..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {creating ? "Starting Session..." : "Start Interview"}
            </button>
          </form>

          {/* Right column: History & Roadmaps */}
          <div className="space-y-6">
            <div className="border border-slate-200 rounded-xl p-5">
              <h3 className="font-bold text-black text-sm mb-3 flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-600" /> Interview History
              </h3>
              {loading ? (
                <div className="py-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-emerald-600" /></div>
              ) : sessions.length === 0 ? (
                <p className="text-xs text-slate-500">No interview sessions yet. Configure and start your first session.</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {sessions.map((s) => (
                    <div key={s.id} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={s.status === "completed" ? `/interviews/results/${s.id}` : `/interviews/session/${s.id}`}
                          className="text-sm font-semibold text-black hover:text-emerald-700 truncate block"
                        >
                          {s.target_role} · {s.mode}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {s.status} {s.status === "completed" && s.overall_score != null ? `· ${s.overall_score}%` : ""}
                        </div>
                      </div>
                      <button onClick={() => handleDeleteSession(s.id)} className="p-1 text-slate-400 hover:text-red-600" title="Delete session">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl p-5">
              <h3 className="font-bold text-black text-sm mb-3 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-600" /> Improvement Roadmaps
              </h3>
              {roadmaps.length === 0 ? (
                <p className="text-xs text-slate-500">Complete an interview to generate a 7, 15, or 30-day roadmap.</p>
              ) : (
                <div className="space-y-2.5">
                  {roadmaps.map((rm) => (
                    <Link
                      key={rm.id}
                      href={rm.session_id ? `/interviews/results/${rm.session_id}` : "/interviews"}
                      className="block p-3 rounded-lg border border-slate-200 hover:border-emerald-500"
                    >
                      <div className="text-sm font-semibold text-black">{rm.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{rm.horizon_days} days · {rm.progress_pct}% completed</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Consent Modal for Voice/Video */}
      {showConsentModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center gap-2 font-bold text-black">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Audio &amp; Video Consent
            </div>
            <p className="text-sm text-slate-700">
              Before starting a {mode} interview, please confirm you consent to microphone/camera preview and speech transcription for this AI practice simulation (30-day retention).
            </p>
            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
              Privacy guarantee: EdWorld never uses facial expressions, eye contact, appearance, or inferred emotions to score interviews or determine employability.
            </p>
            <label className="flex items-start gap-2 text-sm text-black cursor-pointer">
              <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} className="mt-1" />
              <span>I consent to audio/video processing for this practice session.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowConsentModal(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button
                type="button"
                disabled={!consentChecked || creating}
                onClick={() => createAndLaunch(true)}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {creating ? "Starting..." : "Consent & Start"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
