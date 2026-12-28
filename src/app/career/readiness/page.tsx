"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { 
  ShieldCheck, 
  Target, 
  Sparkles, 
  ArrowRight, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Code2, 
  FileText, 
  Video, 
  Briefcase, 
  TrendingUp, 
  Loader2,
  ChevronRight,
  Layers,
  Award
} from "lucide-react";
import { CareerReadinessOverview, CareerGapAnalysis } from "@/lib/types/career-intelligence";

const TARGET_ROLES = [
  "Full Stack Software Engineer",
  "Backend Engineer",
  "AI / Machine Learning Engineer",
  "Cybersecurity Analyst / AppSec Engineer"
];

export default function CareerReadinessPage() {
  const { user, profile } = useAuth();
  const [selectedRole, setSelectedRole] = useState("Full Stack Software Engineer");
  const [readiness, setReadiness] = useState<CareerReadinessOverview | null>(null);
  const [gapAnalysis, setGapAnalysis] = useState<CareerGapAnalysis | null>(null);
  const [loading, setLoading] = useState(true);

  const [retry, setRetry] = useState(0);
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (!changed && profile?.targetRole && TARGET_ROLES.includes(profile.targetRole)) setSelectedRole(profile.targetRole);
  }, [profile?.targetRole, changed]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setReadiness(null);
    setGapAnalysis(null);
    const timer = setTimeout(() => controller.abort(), 15000);
    fetch("/api/career/readiness?role=" + encodeURIComponent(selectedRole), { signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (current && data?.readiness) {
          setReadiness(data.readiness);
          setGapAnalysis(data.gapAnalysis);
        }
      })
      .catch(() => {})
      .finally(() => { clearTimeout(timer); if (current) setLoading(false); });
    return () => { current = false; clearTimeout(timer); controller.abort(); };
  }, [user?.uid, selectedRole, retry]);

  return (
    <div className="min-h-screen bg-background py-8 px-4 sm:px-6 lg:px-8 font-sans selection:bg-brand-wash selection:text-black">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 sm:p-8 border-border border-b">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-background text-brand text-xs font-bold font-mono">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>CAREER REPORT</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-display text-foreground tracking-tight">
              Skills to practise
            </h1>
            <p className="text-xs sm:text-sm text-foreground">
              Compare your saved work with a role. Missing evidence means we need more information.
            </p>
          </div>

          {/* Target Role Selector */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-foreground whitespace-nowrap">Target Role:</label>
            <select
              value={selectedRole}
              aria-label="Target role" style={{ minWidth: 0, maxWidth: "100%" }} onChange={(e) => { setChanged(true); setSelectedRole(e.target.value); }}
              className="px-3.5 py-2 rounded-2xl bg-background border border-border text-xs font-bold text-foreground focus:outline-none"
            >
              {TARGET_ROLES.map(role => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
          </div>
        </div>

        {!loading && !readiness ? <div role="alert">Couldn’t load your report. <button className="min-h-11 underline" onClick={() => setRetry(n => n + 1)}>Try again</button></div> : !readiness ? (
          <div className="p-16 border-border text-center space-y-3 border-b">
            <Loader2 className="w-8 h-8 text-brand animate-spin mx-auto" />
            <p className="text-xs text-foreground font-bold">Checking your evidence…</p>
          </div>
        ) : (
          <div className="space-y-6">
            
            {/* Overview Banner Card */}
            <div className="p-6 sm:p-8 border-border space-y-4 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                    readiness.overallHealth === "on_track"
                      ? "bg-background text-brand"
                      : "bg-background text-brand"
                  }`}>
                    <Target className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-foreground">
                      {selectedRole} Readiness
                    </h3>
                    <p className="text-xs text-foreground">
                      Status: <span className="font-bold text-foreground uppercase">{readiness.overallHealth.replace("_", " ")}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link href="/career">
                    <button className="px-4 py-2 rounded-2xl bg-background hover:bg-background text-white text-xs font-bold transition-all flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-brand" />
                      <span>Ask Copilot</span>
                    </button>
                  </Link>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-foreground leading-relaxed bg-background p-4 rounded-2xl border border-border">
                {readiness.summaryNarrative}
              </p>
            </div>

            {/* 9 Dimensions Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {readiness.dimensions.map((dim) => {
                const isStrong = dim.status === "verified_strong";
                const isProgressing = dim.status === "progressing";
                return (
                  <div
                    key={dim.key}
                    className="bg-white rounded-3xl p-6 border border-border hover:border-border/20 shadow-sm flex flex-col justify-between space-y-4 transition-all"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                          {dim.title}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isStrong
                            ? "bg-emerald-50 text-emerald-700"
                            : isProgressing
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}>
                          {dim.status.replace("_", " ")}
                        </span>
                      </div>

                      <p className="text-xs text-foreground font-medium leading-relaxed">
                        {dim.statusExplanation}
                      </p>

                      {dim.evidenceItems.length > 0 && (
                        <div className="pt-2 flex flex-wrap gap-1.5">
                          {dim.evidenceItems.slice(0, 3).map((item, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-lg bg-background border border-border text-[10px] text-foreground font-mono"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-border">
                      <Link
                        href={dim.recommendedNextAction.href}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:text-foreground transition-colors"
                      >
                        <span>{dim.recommendedNextAction.label}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Detailed Skill Gap Analysis */}
            {gapAnalysis && (
              <div className="p-6 sm:p-8 border-border space-y-6 border-b">
                <div className="space-y-1">
                  <h3 className="text-xl font-black text-foreground">Target Skill Gap Deep-Dive</h3>
                  <p className="text-xs text-foreground">
                    Granular breakdown of verified competencies vs role requirements.
                  </p>
                </div>

                <div className="space-y-3">
                  {gapAnalysis.skillGaps.map((gap) => (
                    <div
                      key={gap.skillId}
                      className="p-4 rounded-2xl bg-background border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-black text-foreground">{gap.skillName}</h4>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            gap.currentState === "strong"
                              ? "bg-emerald-100 text-emerald-800"
                              : gap.currentState === "developing"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-rose-100 text-rose-800"
                          }`}>
                            {gap.currentState.replace("_", " ")}
                          </span>
                        </div>
                        <p className="text-[11px] text-foreground">{gap.gapReason}</p>
                      </div>

                      <div className="min-w-0 sm:max-w-[45%]">
                        <p className="text-sm">{gap.recommendedAction}</p>
                        <Link className="inline-flex items-center min-h-11 text-sm underline" href={gap.currentState === "insufficient_evidence" ? "/edbuild/teams" : "/interviews"}>
                          {gap.currentState === "insufficient_evidence" ? "Build a project" : "Practise an interview"}
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}

      </div>
    </div>
  );
}
