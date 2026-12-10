"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Save, Download, Share2, Sparkles, BarChart3, Target,
  History, Undo2, Redo2, Loader2, AlertCircle, CheckCircle2, Trash2
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import type { ATSAnalysisResult, ResumeStructuredContent } from "@/lib/resume/ats-analyzer";

export default function ResumeEditorPage() {
  return (
    <AuthGuard>
      <ResumeEditorContent />
    </AuthGuard>
  );
}

function ResumeEditorContent() {
  const params = useParams<{ id: string }>();
  const resumeId = params?.id;

  const [title, setTitle] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [templateId, setTemplateId] = useState("fresher");
  const [content, setContent] = useState<ResumeStructuredContent>({
    personalInfo: {},
    summary: "",
    skills: [],
    education: [],
    experience: [],
    internships: [],
    projects: [],
    certifications: [],
    achievements: [],
  });

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<ResumeStructuredContent[]>([]);
  const [redoStack, setRedoStack] = useState<ResumeStructuredContent[]>([]);

  const [evidenceProjects, setEvidenceProjects] = useState<Array<{
    id: string; title: string; individual_contribution: string; skills?: string[];
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Analysis, JD Match, AI Optimizer, Versions, Share
  const [ats, setAts] = useState<ATSAnalysisResult | null>(null);
  const [jdText, setJdText] = useState("");
  const [jdMatch, setJdMatch] = useState<{ matchScore: number; matchingSkills: string[]; missingKeywords: string[]; disclaimer: string } | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{ suggestedSummary?: string; grammarFixes?: string[]; coverLetter?: string } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [versions, setVersions] = useState<{ id: string; version_number: number; change_note: string; created_at: string }[]>([]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadResume = useCallback(async () => {
    if (!resumeId) return;
    setLoading(true);
    try {
      const [rRes, vRes] = await Promise.all([
        fetch(`/api/resume/${resumeId}`, { credentials: "include" }),
        fetch(`/api/resume/${resumeId}/versions`, { credentials: "include" }),
      ]);
      const rJson = await rRes.json();
      if (!rRes.ok) throw new Error(rJson.error || "Failed to load resume");
      setTitle(rJson.resume.title);
      setTargetRole(rJson.resume.target_role || "");
      setTemplateId(rJson.resume.template_id || "fresher");
      setContent(rJson.resume.content || {});
      if (vRes.ok) {
        const vJson = await vRes.json();
        setVersions(vJson.versions || []);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load resume");
    } finally {
      setLoading(false);
    }
  }, [resumeId]);

  useEffect(() => {
    loadResume();
    const controller = new AbortController();
    fetch("/api/career/evidence", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data?.evidence)) {
          setEvidenceProjects(data.evidence.filter((item: { edbuild_group_id?: string; individual_contribution?: string }) =>
            item.edbuild_group_id && item.individual_contribution));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [loadResume]);

  const updateContent = (next: ResumeStructuredContent) => {
    setUndoStack((prev) => [...prev.slice(-15), content]);
    setRedoStack([]);
    setContent(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, content]);
    setContent(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, content]);
    setContent(next);
  };

  const handleSave = async (note = "Manual save") => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/resume/${resumeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title, targetRole, templateId, content, changeNote: note }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      showToast(`Saved (ATS: ${json.atsScore}/100)`);
      loadResume();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeATS = async () => {
    const res = await fetch("/api/resume/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ resumeId, content }),
    });
    const json = await res.json();
    if (res.ok) setAts(json.analysis);
    else setError(json.error || "Analysis failed");
  };

  const handleMatchJD = async () => {
    if (!jdText.trim()) return;
    const res = await fetch("/api/resume/job-match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ resumeId, targetRole, jobDescription: jdText, content }),
    });
    const json = await res.json();
    if (res.ok) setJdMatch(json.match);
    else setError(json.error || "JD match failed");
  };

  const handleOptimizeAI = async (action: "optimize" | "cover_letter") => {
    setAiBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/resume/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ resumeId, action, targetRole, jobDescription: jdText, content }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI optimization unavailable");
      setAiSuggestion(json.suggestions);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "AI request failed");
    } finally {
      setAiBusy(false);
    }
  };

  const handleExport = async (format: "pdf" | "docx" | "txt" | "md" | "html") => {
    const res = await fetch(`/api/resume/${resumeId}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ format }),
    });
    if (!res.ok) {
      setError("Export failed");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "resume").replace(/[^a-z0-9_-]+/gi, "_")}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateShare = async () => {
    const res = await fetch(`/api/resume/${resumeId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ expiresInDays: 14 }),
    });
    const json = await res.json();
    if (res.ok) {
      const full = `${window.location.origin}${json.sharePath}`;
      setShareUrl(full);
      showToast("Share link created (14-day expiry)");
    }
  };

  const handleRevokeShare = async () => {
    await fetch(`/api/resume/${resumeId}/share`, { method: "DELETE", credentials: "include" });
    setShareUrl(null);
    showToast("Share links revoked");
  };

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <Link href="/resumes" className="text-sm text-slate-600 hover:text-black inline-flex items-center gap-1">
              <ArrowLeft className="w-4 h-4" /> Resumes
            </Link>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="font-bold text-lg text-black border-b border-transparent focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleUndo} disabled={undoStack.length === 0} className="p-2 border border-slate-300 rounded-lg disabled:opacity-40" title="Undo">
              <Undo2 className="w-4 h-4" />
            </button>
            <button onClick={handleRedo} disabled={redoStack.length === 0} className="p-2 border border-slate-300 rounded-lg disabled:opacity-40" title="Redo">
              <Redo2 className="w-4 h-4" />
            </button>
            <button onClick={() => handleSave()} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
              <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save"}
            </button>
            <button onClick={() => handleExport("pdf")} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
            <button onClick={() => handleExport("docx")} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              <Download className="w-3.5 h-3.5" /> DOCX
            </button>
            <button onClick={() => handleExport("md")} className="px-2.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              MD
            </button>
            <button onClick={handleCreateShare} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
          </div>
        </div>

        {toast && <div className="p-3 rounded-lg bg-emerald-600 text-white text-sm font-medium flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {toast}</div>}
        {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}
        {shareUrl && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono break-all">{shareUrl}</span>
            <button onClick={handleRevokeShare} className="inline-flex items-center gap-1 text-red-700 font-semibold hover:underline">
              <Trash2 className="w-3.5 h-3.5" /> Revoke
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 cols: Structured Resume Form */}
            <div className="lg:col-span-2 space-y-5">
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="font-bold text-black text-sm">Personal Information</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    placeholder="Full Name"
                    value={content.personalInfo?.fullName || ""}
                    onChange={(e) => updateContent({ ...content, personalInfo: { ...content.personalInfo, fullName: e.target.value } })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="Email"
                    value={content.personalInfo?.email || ""}
                    onChange={(e) => updateContent({ ...content, personalInfo: { ...content.personalInfo, email: e.target.value } })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="Phone"
                    value={content.personalInfo?.phone || ""}
                    onChange={(e) => updateContent({ ...content, personalInfo: { ...content.personalInfo, phone: e.target.value } })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="LinkedIn or GitHub URL"
                    value={content.personalInfo?.linkedin || ""}
                    onChange={(e) => updateContent({ ...content, personalInfo: { ...content.personalInfo, linkedin: e.target.value } })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="font-bold text-black text-sm">Professional Summary</h2>
                <textarea
                  rows={3}
                  value={content.summary || ""}
                  onChange={(e) => updateContent({ ...content, summary: e.target.value })}
                  placeholder="20-80 word summary aligned with your target role..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="font-bold text-black text-sm">Technical Skills (comma-separated)</h2>
                <input
                  value={(content.skills || []).join(", ")}
                  onChange={(e) => updateContent({ ...content, skills: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                  placeholder="TypeScript, React, PostgreSQL, Python"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-black text-sm">Projects ({(content.projects || []).length})</h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateContent({
                        ...content,
                        projects: [...(content.projects || []), { name: "New Project", techStack: [], description: "", bullets: [] }],
                      })
                    }
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    + Add Project
                  </button>
                </div>
                {evidenceProjects.length > 0 && (
                  <label className="block text-sm">
                    Add from career evidence
                    <select value="" className="mt-1 block w-full rounded-md border border-border p-2"
                      onChange={event => {
                        const item = evidenceProjects.find(project => project.id === event.target.value);
                        const projects = content.projects || [];
                        if (!item || projects.some(project => project.name === item.title &&
                          project.bullets?.includes(item.individual_contribution))) return;
                        updateContent({ ...content, projects: [...projects, {
                          name: item.title, techStack: item.skills || [], description: "", bullets: [item.individual_contribution],
                        }] });
                      }}>
                      <option value="">Select a team project</option>
                      {evidenceProjects.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                  </label>
                )}
                {(content.projects || []).map((pr, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <input
                      value={pr.name}
                      onChange={(e) => {
                        const next = [...(content.projects || [])];
                        next[idx] = { ...pr, name: e.target.value };
                        updateContent({ ...content, projects: next });
                      }}
                      className="w-full px-2.5 py-1.5 text-sm font-semibold border border-slate-300 rounded bg-white"
                    />
                    <textarea
                      rows={2}
                      value={pr.description || ""}
                      onChange={(e) => {
                        const next = [...(content.projects || [])];
                        next[idx] = { ...pr, description: e.target.value };
                        updateContent({ ...content, projects: next });
                      }}
                      placeholder="Describe architecture, stack, and measurable outcomes..."
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Right Sidebar: ATS Analysis, JD Match, AI Optimizer & Versions */}
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-black text-sm flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-emerald-600" /> ATS Analysis
                  </h3>
                  <button onClick={handleAnalyzeATS} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                    Analyze
                  </button>
                </div>
                {ats && (
                  <div className="space-y-2 text-xs">
                    <div className="text-xl font-bold text-emerald-700">{ats.overallScore} / 100</div>
                    <div className="text-slate-600">{ats.disclaimer}</div>
                    <ul className="list-disc pl-4 text-slate-700 space-y-1">
                      {ats.improvements.map((imp, i) => <li key={i}>{imp}</li>)}
                    </ul>
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="font-bold text-black text-sm flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-emerald-600" /> Job Description Match
                </h3>
                <textarea
                  rows={3}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste target job description..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <div className="flex gap-2">
                  <button onClick={handleMatchJD} className="flex-1 py-1.5 text-xs font-semibold rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50">
                    Match JD
                  </button>
                  <button onClick={() => handleOptimizeAI("optimize")} disabled={aiBusy} className="flex-1 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center justify-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> AI Optimize
                  </button>
                </div>
                {jdMatch && (
                  <div className="text-xs space-y-1 pt-2 border-t border-slate-100">
                    <div className="font-bold text-black">Estimated Match: {jdMatch.matchScore}%</div>
                    <div className="text-emerald-700">Matching: {jdMatch.matchingSkills.join(", ") || "None"}</div>
                    <div className="text-amber-700">Missing Keywords: {jdMatch.missingKeywords.join(", ") || "None"}</div>
                  </div>
                )}
                {aiSuggestion && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-2">
                    <div className="font-bold text-emerald-900">AI Suggestion (Approve before applying)</div>
                    {aiSuggestion.suggestedSummary && <p>{aiSuggestion.suggestedSummary}</p>}
                    {aiSuggestion.suggestedSummary && (
                      <button
                        type="button"
                        onClick={() => updateContent({ ...content, summary: aiSuggestion.suggestedSummary })}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                      >
                        Apply Summary
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-2">
                <h3 className="font-bold text-black text-sm flex items-center gap-1.5">
                  <History className="w-4 h-4 text-emerald-600" /> Version History ({versions.length})
                </h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                  {versions.map((v) => (
                    <div key={v.id} className="p-2 rounded bg-slate-50 border border-slate-200 flex justify-between">
                      <span className="font-semibold">v{v.version_number}</span>
                      <span className="text-slate-600 truncate ml-2">{v.change_note}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
