"use client";

export const dynamic = "force-dynamic";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ArrowRight, Loader2, Sparkles } from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import { useAuth } from "@/lib/auth-context";
import { resolveOnboardingReturnDestination } from "@/lib/auth/redirect-validator";

const ONBOARDING_OPTIONS = [
  { id: "manage_college_life", label: "Manage college life", desc: "Timetable, attendance & daily tasks" },
  { id: "pass_examinations", label: "Pass examinations", desc: "Notes, revision plans & past papers" },
  { id: "find_friends", label: "Find friends", desc: "Campus communities & interest squads" },
  { id: "discover_events", label: "Discover events", desc: "Fests, workshops & hackathons" },
  { id: "find_earning_opportunities", label: "Find earning opportunities", desc: "Scholarships, grants & part-time work" },
  { id: "learn_new_skills", label: "Learn new skills", desc: "Beginner-friendly guides & daily practice" },
  { id: "find_internships", label: "Find internships", desc: "Resumes, mock interviews & openings" },
  { id: "build_projects", label: "Build projects", desc: "Turn ideas into real portfolio work" },
  { id: "explore_research", label: "Explore research", desc: "Papers, teammates & academic reports" },
  { id: "just_explore", label: "Just explore", desc: "Show me a bit of everything" },
];

export default function OnboardingPage() {
  return (
    <AuthGuard>
      <OnboardingContent />
    </AuthGuard>
  );
}

function OnboardingContent() {
  const router = useRouter();
  const { role } = useAuth();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/onboarding/preferences", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.preferences?.goals) setSelected(j.preferences.goals);
      })
      .catch(() => {});
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = async (skipped: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ goals: skipped ? ["just_explore"] : selected, skipped }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Could not save preferences");
      }
      const params = new URLSearchParams(window.location.search);
      router.replace(resolveOnboardingReturnDestination(params, role || undefined));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-black py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" /> Quick Setup (10 seconds)
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-black">What brings you to EdWorld?</h1>
          <p className="text-sm text-slate-600">
            Select as many as you like. We&apos;ll personalize your EdToday homepage—and you can skip or change this anytime.
          </p>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ONBOARDING_OPTIONS.map((opt) => {
            const active = selected.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggle(opt.id)}
                className={`p-4 rounded-xl border text-left transition-colors flex items-start justify-between gap-3 ${
                  active ? "border-emerald-600 bg-emerald-50" : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="font-bold text-sm text-black">{opt.label}</div>
                  <div className="text-xs text-slate-600 mt-0.5">{opt.desc}</div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                    active ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300"
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-black"
          >
            Skip for now
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Continue to EdToday <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
