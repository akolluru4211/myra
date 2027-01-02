"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderKanban, Plus, Github, ArrowRight, Globe, Loader2,
  AlertCircle, CheckCircle2, Layers
} from "lucide-react";
import { PROBLEM_STATEMENTS_DATA } from "@/lib/projects/problem-statements-data";
import { buildCapstoneDraft } from "@/lib/projects/capstone-draft";
import ProblemStudio from "@/components/project/ProblemStudio";
import AuthGuard from "@/components/auth/AuthGuard";

interface ProjectDoc {
  id: string;
  title: string;
  project_type: string;
  problem_statement: string;
  tech_stack: string[];
  github_url: string | null;
  demo_url: string | null;
  is_published: boolean;
  updated_at: string;
  author_name?: string;
}

const PROJECT_TYPES = [
  "Academic Project",
  "Year 3 Capstone",
  "Year 4 Capstone",
  "Mini Project",
  "Major Project",
  "Hackathon Project",
  "Personal Project",
  "Startup Prototype",
  "Research Project",
  "Open Source",
];

export default function ProjectStudioPage() {
  return (
    <AuthGuard>
      <ProjectStudioContent />
    </AuthGuard>
  );
}

function ProjectStudioContent() {
  const router = useRouter();
  const [tab, setTab] = useState<"problems" | "my" | "published" | "create" | "import">("problems");
  const [myProjects, setMyProjects] = useState<ProjectDoc[]>([]);
  const [publishedProjects, setPublishedProjects] = useState<ProjectDoc[]>([]);
  const [edbuildProjects, setEdbuildProjects] = useState<{ id: string; name: string; category: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [briefId, setBriefId] = useState("");
  const brief = PROBLEM_STATEMENTS_DATA.find(item => item.id === briefId);

  // Create form
  const [title, setTitle] = useState("");
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const capstone = projectType.endsWith(" Capstone");
  const [problemStatement, setProblemStatement] = useState("");
  const [proposedSolution, setProposedSolution] = useState("");
  const [techStackText, setTechStackText] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [creating, setCreating] = useState(false);

  // Import forms
  const [importRepoUrl, setImportRepoUrl] = useState("");
  const [importingGh, setImportingGh] = useState(false);
  const [selectedEdBuildId, setSelectedEdBuildId] = useState("");
  const [importingEb, setImportingEb] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [myRes, pubRes, ebRes] = await Promise.all([
        fetch("/api/project-studio/projects?scope=my", { credentials: "include" }),
        fetch("/api/project-studio/projects?scope=published", { credentials: "include" }),
        fetch("/api/edbuild/projects?scope=my", { credentials: "include" }),
      ]);
      const myJson = await myRes.json();
      if (!myRes.ok) throw new Error(myJson.error || "Failed to load projects");
      setMyProjects(myJson.projects || []);
      if (pubRes.ok) {
        const pubJson = await pubRes.json();
        setPublishedProjects(pubJson.projects || []);
      }
      if (ebRes.ok) {
        const ebJson = await ebRes.json();
        setEdbuildProjects(ebJson.projects || []);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load Project Studio");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/project-studio/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim(),
          projectType,
          ...(capstone ? buildCapstoneDraft(title.trim(), problemStatement.trim(), brief) : { problemStatement: problemStatement.trim() }),
          proposedSolution: proposedSolution.trim(),
          techStack: techStackText.split(",").map((s) => s.trim()).filter(Boolean),
          githubUrl: githubUrl.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Create failed");
      router.push(`/projects/${json.project.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Create failed");
      setCreating(false);
    }
  };

  const handleImportGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importRepoUrl.trim()) return;
    setImportingGh(true);
    setError(null);
    try {
      const res = await fetch("/api/project-studio/import/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ repoUrl: importRepoUrl.trim(), createDocument: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "GitHub import failed");
      showToast("GitHub repository imported!");
      router.push(`/projects/${json.project.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "GitHub import failed");
    } finally {
      setImportingGh(false);
    }
  };

  const handleImportEdBuild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEdBuildId) return;
    setImportingEb(true);
    setError(null);
    try {
      const res = await fetch("/api/project-studio/import/edbuild", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ edbuildProjectId: selectedEdBuildId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "EdBuild import failed");
      showToast("EdBuild project imported!");
      router.push(`/projects/${json.project.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "EdBuild import failed");
    } finally {
      setImportingEb(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-black">Project Studio</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Document projects, generate Mermaid diagrams, map Proof-of-Skill evidence, and publish to your portfolio &amp; resume.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/edbuild" className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              EdBuild Workspace
            </Link>
            <Link href="/resumes" className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
              ATS Resume Studio
            </Link>
            <button
              onClick={() => setTab("create")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Plus className="w-4 h-4" /> New Project
            </button>
          </div>
        </div>

        {toast && <div className="p-3 rounded-lg bg-emerald-600 text-white text-sm font-medium flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {toast}</div>}
        {error && tab !== "problems" && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</div>}

        <section className="py-3">
          <h2 className="font-semibold">Final-year project maker</h2>
          <p className="my-2 text-sm">Build your third- or fourth-year project report. Draft and edit for free. Print or download for ₹599 per project.</p>
          <button type="button" onClick={() => { setProjectType("Year 4 Capstone"); setTab("create"); }} className="underline font-semibold">Start a capstone</button>
        </section>
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { key: "problems", label: "Problem Studio" },
              { key: "my", label: `My Projects (${myProjects.length})` },
              { key: "published", label: `Published Showcase (${publishedProjects.length})` },
              { key: "import", label: "Import from EdBuild / GitHub" },
              { key: "create", label: "Create Project" },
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

        {tab === "problems" && <ProblemStudio />}

        {tab === "my" && (
          loading ? (
            <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
          ) : myProjects.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-slate-300 rounded-xl">
              <FolderKanban className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="font-semibold text-black">No documented projects yet</p>
              <p className="text-xs text-slate-500 mt-1">Create a project or import from EdBuild or GitHub.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myProjects.map((p) => (
                <div key={p.id} className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-emerald-500 transition-colors">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 text-xs font-semibold rounded bg-slate-100 text-slate-700">{p.project_type}</span>
                      {p.is_published && <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1"><Globe className="w-3 h-3" /> Published</span>}
                    </div>
                    <Link href={`/projects/${p.id}`} className="block mt-2 text-lg font-bold text-black hover:text-emerald-700">
                      {p.title}
                    </Link>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{p.problem_statement || "No problem statement yet."}</p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {(p.tech_stack || []).slice(0, 4).map((s) => (
                        <span key={s} className="px-2 py-0.5 text-[11px] bg-slate-100 text-slate-700 rounded">{s}</span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <Link href={`/projects/${p.id}`} className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 hover:underline">
                      Open Studio <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {tab === "published" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {publishedProjects.length === 0 ? (
              <p className="text-sm text-slate-500">No published projects yet.</p>
            ) : (
              publishedProjects.map((p) => (
                <div key={p.id} className="border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-emerald-700 font-semibold">{p.project_type}</div>
                  <Link href={`/projects/${p.id}`} className="block mt-1 text-lg font-bold text-black hover:text-emerald-700">
                    {p.title}
                  </Link>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{p.problem_statement}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "import" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={handleImportEdBuild} className="border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-bold text-black flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600" /> Import from EdBuild
              </h2>
              <p className="text-xs text-slate-600">Reuse your active EdBuild project record and team contributions.</p>
              <select value={selectedEdBuildId} onChange={(e) => setSelectedEdBuildId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select an EdBuild project...</option>
                {edbuildProjects.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.category})</option>)}
              </select>
              <button type="submit" disabled={!selectedEdBuildId || importingEb} className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
                {importingEb ? "Importing..." : "Import EdBuild Project"}
              </button>
            </form>

            <form onSubmit={handleImportGithub} className="border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-bold text-black flex items-center gap-2">
                <Github className="w-4 h-4 text-emerald-600" /> Import from GitHub
              </h2>
              <p className="text-xs text-slate-600">Fetches real repository metadata, languages, and README from GitHub.</p>
              <input
                required
                type="url"
                value={importRepoUrl}
                onChange={(e) => setImportRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button type="submit" disabled={importingGh} className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
                {importingGh ? "Fetching Repo..." : "Import GitHub Repo"}
              </button>
            </form>
          </div>
        )}

        {tab === "create" && (
          <form onSubmit={handleCreate} className="max-w-2xl border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-bold text-black text-lg">{capstone ? "Create your capstone" : "Create Project Documentation"}</h2>
            {capstone && <label className="block text-sm font-semibold">Project catalogue
              <select className="mt-1 w-full rounded-lg border p-3" value={briefId} onChange={e => {
                const selected = PROBLEM_STATEMENTS_DATA.find(item => item.id === e.target.value);
                setBriefId(e.target.value);
                setTitle(selected?.title || "");
                setProblemStatement(selected?.problemStatement || "");
                setProposedSolution(selected?.starterArchitecture || "");
                setTechStackText(selected?.techStack.join(", ") || "");
              }}>
                <option value="">Use my own title</option>
                {PROBLEM_STATEMENTS_DATA.map(item => <option key={item.id} value={item.id}>{item.domain} · {item.title}</option>)}
              </select>
            </label>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project Title *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select value={projectType} onChange={(e) => setProjectType(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {PROJECT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Problem Statement</label>
              <textarea rows={2} value={problemStatement} onChange={(e) => setProblemStatement(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Proposed Solution</label>
              <textarea rows={2} value={proposedSolution} onChange={(e) => setProposedSolution(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tech Stack (comma-separated)</label>
                <input value={techStackText} onChange={(e) => setTechStackText(e.target.value)} placeholder="Next.js, PostgreSQL" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub URL (optional)</label>
                <input type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
            </div>
            <button type="submit" disabled={creating} className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
              {creating ? "Creating..." : "Create Project Studio"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
