"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckSquare, Square, Sparkles, Loader2, AlertCircle } from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

interface ReportData {
  overall_score: number;
  rubric_scores: Record<string, number | null>;
  strong_answers: string[];
  missed_concepts: string[];
  areas_of_improvement: string[];
  summary: string;
  disclaimer: string;
}

interface RoadmapData {
  id: string;
  title: string;
  horizon_days: number;
  progress_pct: number;
  tasks: { day: number; topic: string; exercise: string; codingChallenge: string; resource: string; completed: boolean }[];
}

export default function InterviewResultsPage() {
  return (
    <AuthGuard>
      <InterviewResultsContent />
    </AuthGuard>
  );
}

function InterviewResultsContent() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params?.sessionId;

  const [project, setProject] = useState<{ title: string; contribution?: string } | null>(null);
  const [report, setReport] = useState<ReportData | null>(null);
  const [roadmap, setRoadmap] = useState<RoadmapData | null>(null);
  const [horizonDays, setHorizonDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/interview/${sessionId}/report`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load report");
      setReport(json.report);
      setProject(json.project ?? null);
      setRoadmap(json.roadmap);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load report");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleGenerateRoadmap = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch(`/api/interview/${sessionId}/roadmap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ horizonDays }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Roadmap generation failed");
      setRoadmap(json.roadmap);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to generate roadmap");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (idx: number) => {
    if (!roadmap) return;
    const res = await fetch(`/api/interview/${sessionId}/roadmap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ roadmapId: roadmap.id, toggleTaskIndex: idx }),
    });
    const json = await res.json();
    if (res.ok && json.roadmap) setRoadmap(json.roadmap);
  };

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <Link href="/interviews" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-black">
          <ArrowLeft className="w-4 h-4" /> Back to Interview Studio
        </Link>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : !report ? (
          <div className="p-6 border border-slate-200 rounded-xl">No performance report generated for this session yet.</div>
        ) : (
          <>
            <div className="border border-slate-200 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-black">Interview Practice Report</h1>
                  <p className="text-xs text-slate-500 mt-1">{report.summary?.startsWith("Includes local checklist") ? "Practice checklist · keyword coverage only" : report.disclaimer}</p>
                </div>
                <div className="text-3xl font-bold text-emerald-600">{report.summary?.startsWith("Practice only —") ? "Unscored" : `${report.overall_score}%`}</div>
              </div>
              <p className="mt-4 text-sm text-slate-700">{report.summary}</p>
              {project && (
                <section aria-label="EdBuild project context" className="mt-4 space-y-2 break-words border-t border-slate-200 pt-4 text-sm">
                  <h2 className="font-semibold">{project.title}</h2>
                  {project.contribution && (
                    <p><span className="font-semibold">Your recorded contribution</span><br />{project.contribution}</p>
                  )}
                </section>
              )}

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {!report.summary?.startsWith("Practice only —") && Object.entries(report.rubric_scores || {}).map(([k, v]) => (
                  v !== null && (
                    <div key={k} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500 capitalize">{k.replace(/([A-Z])/g, " $1")}</div>
                      <div className="text-lg font-bold text-black mt-0.5">{v}%</div>
                    </div>
                  )
                ))}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-black">Personalized Improvement Roadmap</h2>
                  <p className="text-xs text-slate-500">Saved to your EdWorld account</p>
                </div>
                <div className="flex items-center gap-2">
                  <select value={horizonDays} onChange={(e) => setHorizonDays(Number(e.target.value))} className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value={7}>7-Day Plan</option>
                    <option value={15}>15-Day Plan</option>
                    <option value={30}>30-Day Plan</option>
                  </select>
                  <button
                    onClick={handleGenerateRoadmap}
                    disabled={generating}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Generate Plan
                  </button>
                </div>
              </div>

              {roadmap && (
                <div className="space-y-2.5">
                  <div className="text-sm font-semibold text-emerald-700">
                    {roadmap.title} · {roadmap.progress_pct}% complete
                  </div>
                  {(roadmap.tasks || []).map((t, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleToggleTask(i)}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 flex items-start gap-3 hover:border-emerald-500"
                    >
                      {t.completed ? <CheckSquare className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />}
                      <div className="text-sm">
                        <div className="font-semibold text-black">Day {t.day}: {t.topic}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{t.exercise}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
