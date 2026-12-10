"use client";

export const dynamic = "force-dynamic";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import type { ResumeStructuredContent } from "@/lib/resume/ats-analyzer";

export default function SharedResumePage() {
  const params = useParams<{ token: string }>();
  const [resume, setResume] = useState<{ title: string; targetRole: string; content: ResumeStructuredContent } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.token) return;
    fetch(`/api/resume/share/${params.token}`)
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) throw new Error(j.error || "Link unavailable");
        setResume(j.resume);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [params?.token]);

  return (
    <div className="min-h-screen bg-white text-black py-10 px-4">
      <div className="max-w-3xl mx-auto">
        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : error ? (
          <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-red-800 flex items-center gap-2 text-sm">
            <AlertCircle className="w-4 h-4" /> {error}
          </div>
        ) : resume ? (
          <div className="border border-slate-200 rounded-xl p-8 space-y-6 bg-white">
            <div className="border-b border-slate-200 pb-4">
              <h1 className="text-2xl font-bold text-black">{resume.content.personalInfo?.fullName || resume.title}</h1>
              <p className="text-sm text-slate-600 mt-1">
                {[resume.content.personalInfo?.email, resume.content.personalInfo?.phone, resume.content.personalInfo?.location].filter(Boolean).join(" · ")}
              </p>
            </div>
            {resume.content.summary && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Summary</h2>
                <p className="text-sm text-slate-800">{resume.content.summary}</p>
              </section>
            )}
            {(resume.content.skills || []).length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Skills</h2>
                <p className="text-sm text-slate-800">{resume.content.skills?.join(", ")}</p>
              </section>
            )}
            {(resume.content.experience || []).length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Experience</h2>
                {resume.content.experience?.map((e, i) => (
                  <div key={i} className="mb-3">
                    <div className="font-semibold text-sm text-black">{e.role} — {e.company}</div>
                    <ul className="list-disc pl-5 text-sm text-slate-700 mt-1">
                      {(e.bullets || []).map((b, bi) => <li key={bi}>{b}</li>)}
                    </ul>
                  </div>
                ))}
              </section>
            )}
            {(resume.content.projects || []).length > 0 && (
              <section>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Projects</h2>
                {resume.content.projects?.map((p, i) => (
                  <div key={i} className="mb-3">
                    <div className="font-semibold text-sm text-black">{p.name}</div>
                    {p.description && <p className="text-sm text-slate-700">{p.description}</p>}
                  </div>
                ))}
              </section>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
