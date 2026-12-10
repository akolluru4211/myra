"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText, Plus, Upload, Copy, Trash2, CheckCircle2, AlertCircle,
  Loader2, Sparkles, ArrowRight
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";
import type { ResumeStructuredContent } from "@/lib/resume/ats-analyzer";

interface ResumeRow {
  id: string;
  title: string;
  target_role: string;
  template_id: string;
  last_ats_score: number | null;
  export_count: number;
  updated_at: string;
}

interface TemplateRow {
  id: string;
  name: string;
  category: string;
  description: string;
}

export default function ResumesDashboardPage() {
  return (
    <AuthGuard>
      <ResumesDashboardContent />
    </AuthGuard>
  );
}

function ResumesDashboardContent() {
  const router = useRouter();
  const [resumes, setResumes] = useState<ResumeRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create modal/form
  const [title, setTitle] = useState("");
  const [targetRole, setTargetRole] = useState("Software Engineer");
  const [templateId, setTemplateId] = useState("fresher");
  const [creating, setCreating] = useState(false);

  // Upload & Parse review
  const [uploading, setUploading] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<{
    fileName: string;
    structuredContent: ResumeStructuredContent;
  } | null>(null);

  const loadResumes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/resume", { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load resumes");
      setResumes(json.resumes || []);
      setTemplates(json.templates || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load resumes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/resume/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim() || `${targetRole} Resume`,
          targetRole,
          templateId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create resume");
      router.push(`/resumes/${json.resume.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to create resume");
      setCreating(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/resume/upload", { method: "POST", credentials: "include", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || json.error || "Upload failed");
      setParsedPreview({ fileName: json.fileName, structuredContent: json.structuredContent });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to parse uploaded resume");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveParsed = async () => {
    if (!parsedPreview) return;
    setCreating(true);
    try {
      const res = await fetch("/api/resume/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: parsedPreview.fileName.replace(/\.(pdf|docx|txt)$/i, ""),
          targetRole,
          templateId,
          sourceFileName: parsedPreview.fileName,
          content: parsedPreview.structuredContent,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save resume");
      router.push(`/resumes/${json.resume.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
      setCreating(false);
    }
  };

  const handleDuplicate = async (resumeId: string) => {
    const res = await fetch("/api/resume/duplicate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ resumeId }),
    });
    if (res.ok) {
      showToast("Resume duplicated");
      loadResumes();
    }
  };

  const handleDelete = async (resumeId: string) => {
    if (!confirm("Delete this resume?")) return;
    const res = await fetch(`/api/resume/${resumeId}`, { method: "DELETE", credentials: "include" });
    if (res.ok) {
      showToast("Resume deleted");
      loadResumes();
    }
  };

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-black">ATS Resume Studio</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Build ATS-friendly resumes, analyze compatibility, match job descriptions, and export in PDF/DOCX/MD.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/interviews" className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              AI Mock Interview
            </Link>
            <Link href="/projects" className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              Project Studio
            </Link>
          </div>
        </div>

        {toast && (
          <div className="p-3 rounded-lg bg-emerald-600 text-white text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Create / Upload */}
          <div className="space-y-4">
            <form onSubmit={handleCreate} className="border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-bold text-black text-base flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" /> Create New Resume
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Resume Title</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Backend Internship 2026" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Role</label>
                <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ATS Template</label>
                <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {templates.length > 0 ? (
                    templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)
                  ) : (
                    <option value="fresher">Fresher ATS Classic</option>
                  )}
                </select>
              </div>
              <button type="submit" disabled={creating} className="w-full py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
                {creating ? "Creating..." : "Create & Open Builder"}
              </button>
            </form>

            <div className="border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-bold text-black text-base flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-600" /> Upload Resume (PDF/DOCX/TXT)
              </h2>
              <p className="text-xs text-slate-600">Parse an existing resume and review extracted fields before saving.</p>
              <input type="file" accept=".pdf,.docx,.txt" onChange={handleUpload} disabled={uploading} className="block w-full text-xs text-slate-600" />
              {uploading && <div className="text-xs text-emerald-700 flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Parsing file...</div>}
              {parsedPreview && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                  <div className="font-semibold text-emerald-900">Parsed: {parsedPreview.fileName}</div>
                  <div>Name: {parsedPreview.structuredContent.personalInfo?.fullName || "—"}</div>
                  <div>Skills: {(parsedPreview.structuredContent.skills || []).slice(0, 6).join(", ") || "—"}</div>
                  <button type="button" onClick={handleSaveParsed} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">
                    Review &amp; Save to Studio
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* My Resumes List */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-bold text-black text-lg">My Resumes ({resumes.length})</h2>
            {loading ? (
              <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
            ) : resumes.length === 0 ? (
              <div className="p-10 text-center border border-dashed border-slate-300 rounded-xl">
                <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-semibold text-black">No resumes yet</p>
                <p className="text-xs text-slate-500 mt-1">Create a new ATS resume or upload an existing PDF/DOCX.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {resumes.map((r) => (
                  <div key={r.id} className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-emerald-500 transition-colors">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 text-xs font-semibold rounded bg-slate-100 text-slate-700">{r.template_id}</span>
                        <span className="text-xs font-bold text-emerald-700">
                          {r.last_ats_score !== null ? `ATS: ${r.last_ats_score}/100` : "Not analyzed"}
                        </span>
                      </div>
                      <Link href={`/resumes/${r.id}`} className="block mt-2 text-lg font-bold text-black hover:text-emerald-700">
                        {r.title}
                      </Link>
                      <p className="text-xs text-slate-600 mt-0.5">{r.target_role} · {r.export_count} exports</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <Link href={`/resumes/${r.id}`} className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 hover:underline">
                        Open Editor <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <div className="flex items-center gap-2">
                        <button onClick={() => handleDuplicate(r.id)} className="p-1.5 text-slate-500 hover:text-black" title="Duplicate">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(r.id)} className="p-1.5 text-slate-500 hover:text-red-600" title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ATS Templates showcase */}
            {templates.length > 0 && (
              <div className="pt-4">
                <h3 className="font-bold text-black text-sm mb-3 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" /> ATS-Friendly Templates
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {templates.slice(0, 6).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplateId(t.id)}
                      className={`p-3 rounded-lg border text-left ${templateId === t.id ? "border-emerald-600 bg-emerald-50" : "border-slate-200 hover:border-slate-300"}`}
                    >
                      <div className="text-xs font-bold text-black">{t.name}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{t.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
