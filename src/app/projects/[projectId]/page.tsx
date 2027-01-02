"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import mermaid from "mermaid";
import {
  ArrowLeft, Save, Sparkles, Download, Globe, Award, ShieldCheck,
  Loader2, AlertCircle, CheckCircle2, FileText
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

interface ProjectDoc {
  id: string;
  title: string;
  project_type: string;
  problem_statement: string;
  objectives: string;
  proposed_solution: string;
  architecture_notes: string;
  implementation_details: string;
  results: string;
  tech_stack: string[];
  challenges: string;
  future_improvements: string;
  readme_markdown: string;
  diagrams: { id: string; type: string; title: string; mermaidCode: string }[];
  is_published: boolean;
}

export default function ProjectStudioWorkspacePage() {
  return (
    <AuthGuard>
      <ProjectStudioWorkspaceContent />
    </AuthGuard>
  );
}

function ProjectStudioWorkspaceContent() {
  const params = useParams<{ projectId: string }>();
  const projectId = params?.projectId;

  const [tab, setTab] = useState<"overview" | "diagrams" | "evaluate" | "skills" | "export">("overview");
  useEffect(() => { if (new URLSearchParams(window.location.search).get("print") === "1") setTab("export"); }, []);
  const [project, setProject] = useState<ProjectDoc | null>(null);
  const [evaluations, setEvaluations] = useState<{ overall_score: number; disclaimer: string; suggestions: string[] }[]>([]);
  const [evidence, setEvidence] = useState<{ id: string; title: string; evidence_type: string; verification_level: string }[]>([]);
  const [skills, setSkills] = useState<{ id: string; skill_name: string; verification_level: string }[]>([]);
  const [resumes, setResumes] = useState<{ id: string; title: string }[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Diagram state
  const [diagramTitle, setDiagramTitle] = useState("System Architecture");
  const [diagramCode, setDiagramCode] = useState("flowchart LR\n  Client --> API[Next.js API]\n  API --> DB[(PostgreSQL)]");
  const [diagramSvg, setDiagramSvg] = useState<string>("");
  const [diagramError, setDiagramError] = useState<string | null>(null);

  // Evidence / Skill form
  const [evTitle, setEvTitle] = useState("");
  const [evUrl, setEvUrl] = useState("");
  const [skillName, setSkillName] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadWorkspace = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const [pRes, rRes] = await Promise.all([
        fetch(`/api/project-studio/projects/${projectId}`, { credentials: "include" }),
        fetch("/api/resume", { credentials: "include" }),
      ]);
      const pJson = await pRes.json();
      if (!pRes.ok) throw new Error(pJson.error || "Failed to load project");
      setProject(pJson.project);
      setEvaluations(pJson.evaluations || []);
      setEvidence(pJson.evidence || []);
      setSkills(pJson.skillMappings || []);
      if (pJson.project.diagrams?.[0]) {
        setDiagramTitle(pJson.project.diagrams[0].title);
        setDiagramCode(pJson.project.diagrams[0].mermaidCode);
      }
      if (rRes.ok) {
        const rJson = await rRes.json();
        setResumes(rJson.resumes || []);
        if (rJson.resumes?.[0]) setSelectedResumeId(rJson.resumes[0].id);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (tab !== "diagrams") return;
    mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict" });
    mermaid
      .render(`m-${Date.now()}`, diagramCode)
      .then(({ svg }) => {
        setDiagramSvg(svg);
        setDiagramError(null);
      })
      .catch((err) => {
        setDiagramError(err instanceof Error ? err.message : "Invalid Mermaid syntax");
      });
  }, [tab, diagramCode]);

  const handleSave = async () => {
    if (!project) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/project-studio/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: project.title,
          problemStatement: project.problem_statement,
          proposedSolution: project.proposed_solution,
          architectureNotes: project.architecture_notes,
          implementationDetails: project.implementation_details,
          objectives: project.objectives,
          challenges: project.challenges,
          futureImprovements: project.future_improvements,
          results: project.results,
          readmeMarkdown: project.readme_markdown,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      showToast("Project saved");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateDocs = async () => {
    setAiBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/project-studio/${projectId}/documentation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ mode: "documentation" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI documentation unavailable");
      if (project && json.generated) {
        setProject({
          ...project,
          readme_markdown: json.generated.readmeMarkdown || project.readme_markdown,
          architecture_notes: json.generated.architectureExplanation || project.architecture_notes,
        });
        showToast("AI documentation generated — review & click Save");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to generate docs");
    } finally {
      setAiBusy(false);
    }
  };

  const handleEvaluate = async () => {
    setAiBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/project-studio/${projectId}/evaluate`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Evaluation unavailable");
      showToast("Evaluation complete");
      loadWorkspace();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Evaluation failed");
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const res = await fetch(`/api/project-studio/${projectId}/skills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ kind: "evidence", title: evTitle.trim(), url: evUrl.trim() || undefined }),
    });
    if (res.ok) {
      setEvTitle("");
      setEvUrl("");
      loadWorkspace();
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim()) return;
    const res = await fetch(`/api/project-studio/${projectId}/skills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ skillName: skillName.trim(), evidenceIds: evidence.map((x) => x.id) }),
    });
    if (res.ok) {
      setSkillName("");
      loadWorkspace();
    }
  };

  const handleDownloadReport = async (format: "md" | "docx" | "pdf") => {
    const res = await fetch(`/api/project-studio/${projectId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ format }),
    });
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      if (res.status === 402 && result.checkoutUrl) { window.location.assign(result.checkoutUrl); return; }
      setError(result.error || "Could not download your report. Try again.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(project?.title || "project").replace(/[^a-z0-9_-]+/gi, "_")}_report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePublish = async (target: "portfolio" | "resume") => {
    const res = await fetch(`/api/project-studio/${projectId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ target, resumeId: selectedResumeId }),
    });
    if (res.ok) {
      showToast(target === "resume" ? "Synced to ATS Resume!" : "Published to Portfolio!");
      loadWorkspace();
    }
  };

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-black">
          <ArrowLeft className="w-4 h-4" /> Back to Project Studio
        </Link>

        {toast && <div className="p-3 rounded-lg bg-emerald-600 text-white text-sm font-medium flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {toast}</div>}
        {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}

        {loading || !project ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-semibold text-emerald-700">{project.project_type}</span>
                <h1 className="text-2xl font-bold text-black">{project.title}</h1>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={handleGenerateDocs} disabled={aiBusy} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-emerald-600 text-emerald-700 rounded-lg hover:bg-emerald-50">
                  <Sparkles className="w-3.5 h-3.5" /> AI Docs
                </button>
                <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                  <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              {(
                [
                  { key: "overview", label: "Documentation" },
                  { key: "diagrams", label: "Architecture & Diagrams" },
                  { key: "evaluate", label: "Evaluation Engine" },
                  { key: "skills", label: "Proof-of-Skill" },
                  { key: "export", label: "Reports & Portfolio" },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium ${tab === t.key ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === "overview" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Problem Statement</label>
                  <textarea rows={3} value={project.problem_statement || ""} onChange={(e) => setProject({ ...project, problem_statement: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Proposed &amp; Implemented Solution</label>
                  <textarea rows={3} value={project.proposed_solution || ""} onChange={(e) => setProject({ ...project, proposed_solution: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  {project.project_type.endsWith(" Capstone") && ([
                    ["objectives", "Objectives", "What will you build, and how will you measure success?"],
                    ["architecture_notes", "Design", "Describe your system, materials, or research method."],
                    ["implementation_details", "Implementation", "Explain the steps your team completed."],
                    ["challenges", "Challenges", "Which constraint changed your approach?"],
                    ["results", "Results", "Record measurements, observations, and test outcomes."],
                    ["future_improvements", "Future work", "What would you improve next?"]
                  ] as const).map(([field, label, hint]) => <label key={field} className="block mb-4 text-sm font-semibold">{label}<textarea rows={3} value={project[field] || ""} placeholder={hint} onChange={e => setProject({...project, [field]: e.target.value})} className="block w-full rounded-lg border p-3 font-normal" /></label>)}
                  <label className="block text-xs font-semibold text-slate-700 mb-1">README Markdown</label>
                  <textarea rows={8} value={project.readme_markdown || ""} onChange={(e) => setProject({ ...project, readme_markdown: e.target.value })} className="w-full font-mono text-xs px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>
            )}

            {tab === "diagrams" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <input value={diagramTitle} onChange={(e) => setDiagramTitle(e.target.value)} className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg" />
                  <textarea rows={10} value={diagramCode} onChange={(e) => setDiagramCode(e.target.value)} className="w-full font-mono text-xs p-3 border border-slate-300 rounded-lg" />
                  {diagramError && <div className="text-xs text-red-600">{diagramError}</div>}
                </div>
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 overflow-auto">
                  <div className="text-xs font-semibold text-slate-500 mb-2">Live Mermaid Preview</div>
                  {diagramSvg && <div dangerouslySetInnerHTML={{ __html: diagramSvg }} />}
                </div>
              </div>
            )}

            {tab === "evaluate" && (
              <div className="space-y-4">
                <button onClick={handleEvaluate} disabled={aiBusy} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                  <Award className="w-4 h-4" /> Run AI Project Evaluation
                </button>
                {evaluations.map((ev, i) => (
                  <div key={i} className="border border-slate-200 rounded-xl p-5 space-y-2">
                    <div className="text-xl font-bold text-emerald-700">Score: {ev.overall_score}/100</div>
                    <p className="text-xs text-slate-500">{ev.disclaimer}</p>
                    <ul className="list-disc pl-5 text-sm text-slate-700">
                      {(ev.suggestions || []).map((s, si) => <li key={si}>{s}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {tab === "skills" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="font-bold text-black text-sm">Add Project Evidence</h3>
                  <form onSubmit={handleAddEvidence} className="space-y-2">
                    <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="e.g. Unit test suite pass screenshot" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                    <input type="url" value={evUrl} onChange={(e) => setEvUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                    <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white">Add Evidence</button>
                  </form>
                  <div className="space-y-1.5 pt-2">
                    {evidence.map((e) => (
                      <div key={e.id} className="p-2 rounded bg-slate-50 border border-slate-200 text-xs flex justify-between">
                        <span>{e.title}</span>
                        <span className="text-emerald-700 font-semibold">{e.verification_level}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="font-bold text-black text-sm flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Proof-of-Skill Mappings</h3>
                  <form onSubmit={handleAddSkill} className="flex gap-2">
                    <input value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="e.g. Network Security" className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                    <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white">Map Skill</button>
                  </form>
                  <div className="space-y-1.5 pt-2">
                    {skills.map((s) => (
                      <div key={s.id} className="p-2 rounded bg-slate-50 border border-slate-200 text-xs flex justify-between">
                        <span className="font-semibold">{s.skill_name}</span>
                        <span className="text-slate-600">{s.verification_level}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "export" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="font-bold text-black text-sm flex items-center gap-1.5"><FileText className="w-4 h-4 text-emerald-600" /> Export Project Report</h3>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => handleDownloadReport("pdf")} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"><Download className="w-3.5 h-3.5" /> {project.project_type.endsWith(" Capstone") ? "Print / download PDF" : "PDF"}</button>
                    {project.project_type.endsWith(" Capstone") ? <p className="text-sm">₹599 once for this project. After checkout, return here to download and print your saved report. Later edits are included.</p> : <><button onClick={() => handleDownloadReport("docx")} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"><Download className="w-3.5 h-3.5" /> DOCX</button>
                    <button onClick={() => handleDownloadReport("md")} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"><Download className="w-3.5 h-3.5" /> Markdown</button></>}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="font-bold text-black text-sm flex items-center gap-1.5"><Globe className="w-4 h-4 text-emerald-600" /> Portfolio &amp; ATS Resume Sync</h3>
                  <button onClick={() => handlePublish("portfolio")} className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                    Publish to Portfolio
                  </button>
                  {resumes.length > 0 && (
                    <div className="flex gap-2 pt-2">
                      <select value={selectedResumeId} onChange={(e) => setSelectedResumeId(e.target.value)} className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                        {resumes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
                      </select>
                      <button onClick={() => handlePublish("resume")} className="px-3 py-1.5 text-xs font-semibold border border-emerald-600 text-emerald-700 rounded-lg hover:bg-emerald-50">
                        Sync to Resume
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
