"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Check,
  Compass,
  FolderGit2,
  Loader2,
  Plus,
  Search,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

const CATEGORIES = [
  "All",
  "Software",
  "AI & ML",
  "Startup Idea",
  "Research Paper",
  "Hackathon",
  "Academic",
  "Open Source",
  "Hardware & IoT",
];

const STAGES = [
  "All",
  "Idea",
  "Planning",
  "Team Formation",
  "Development",
  "Testing",
  "Prototype",
  "Launch",
];

interface EdBuildProject {
  id: string;
  name: string;
  short_description: string;
  problem_statement: string;
  category: string;
  stage: string;
  required_skills: string[];
  tech_stack: string[];
  team_size: number;
  member_count: number;
  progress_pct: number;
  visibility: "public" | "private";
  owner_name?: string;
  is_saved?: boolean;
  is_member?: boolean;
}

export default function EdBuildHubPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"discover" | "my" | "saved" | "create">("discover");
  const [projects, setProjects] = useState<EdBuildProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [stage, setStage] = useState("All");

  // Create Project Form
  const [name, setName] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [proposedSolution, setProposedSolution] = useState("");
  const [createCategory, setCreateCategory] = useState("Software");
  const [createStage, setCreateStage] = useState("Idea");
  const [requiredSkills, setRequiredSkills] = useState("");
  const [techStack, setTechStack] = useState("");
  const [teamSize, setTeamSize] = useState(4);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [githubUrl, setGithubUrl] = useState("");
  const [demoUrl, setDemoUrl] = useState("");
  const [deadline, setDeadline] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // AI Planner
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadProjects = useCallback(async () => {
    if (tab === "create") return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ scope: tab });
      if (debouncedSearch.trim()) qs.set("search", debouncedSearch.trim());
      if (category !== "All") qs.set("category", category);
      if (stage !== "All") qs.set("stage", stage);
      const res = await fetch(`/api/edbuild/projects?${qs.toString()}`, { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to load projects.");
        return;
      }
      setProjects(json.projects || []);
    } catch {
      setError("Network error while loading projects.");
    } finally {
      setLoading(false);
    }
  }, [tab, debouncedSearch, category, stage]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleToggleSave = async (projectId: string) => {
    const res = await fetch(`/api/edbuild/projects/${projectId}/save`, {
      method: "POST",
      credentials: "include",
    });
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, is_saved: json.saved } : p))
      );
      if (tab === "saved" && !json.saved) {
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
      }
    }
  };

  const handleShare = (projectId: string) => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/edbuild/projects/${projectId}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId(projectId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAiSuggest = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/edbuild/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "plan",
          projectName: name,
          description: shortDescription || problemStatement,
          category: createCategory,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.data) {
        setAiError(json.error || "AI Assistant unavailable.");
        return;
      }
      const d = json.data;
      if (d.refinedProblemStatement && !problemStatement) setProblemStatement(d.refinedProblemStatement);
      if (Array.isArray(d.suggestedTechStack) && !techStack) setTechStack(d.suggestedTechStack.join(", "));
      setFormMsg("AI suggestions populated below — review and edit before saving.");
    } catch {
      setAiError("Unable to reach AI planning endpoint.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormMsg(null);
    try {
      const res = await fetch("/api/edbuild/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name,
          shortDescription,
          problemStatement,
          proposedSolution,
          category: createCategory,
          stage: createStage,
          requiredSkills,
          techStack,
          teamSize,
          visibility,
          githubUrl,
          demoUrl,
          deadline: deadline || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFormMsg(json.error || "Could not create project.");
        return;
      }
      router.push(`/edbuild/projects/${json.project.id}`);
    } catch {
      setFormMsg("Network error while creating project.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthGuard>
      <div className="min-h-screen bg-white text-black font-sans py-6 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-black">
              EdBuild Project Workspace
            </h1>
            <Link href="/edbuild/teams" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Browse guided team briefs</Link>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Turn ideas into verified projects, startups, and research with Kanban tasks and team milestones.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/squads"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-black inline-flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              <span>EdSquad</span>
            </Link>
            <button
              type="button"
              onClick={() => setTab("create")}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Project</span>
            </button>
          </div>
        </div>

        {/* EdBuild Navigation */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
          {[
            { id: "discover", label: "Discover", icon: Compass },
            { id: "my", label: "My Projects", icon: FolderGit2 },
            { id: "saved", label: "Saved", icon: Bookmark },
            { id: "create", label: "Create Project", icon: Plus },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === "create" ? (
          <form onSubmit={handleCreateProject} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-black">Launch a New EdBuild Project</h2>
                <p className="text-xs text-slate-500">All project details are persisted directly in Postgres.</p>
              </div>
              <button
                type="button"
                onClick={handleAiSuggest}
                disabled={aiLoading}
                className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiLoading ? "Generating..." : "AI Project Planner"}</span>
              </button>
            </div>

            {aiError && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl">{aiError}</p>}
            {formMsg && <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">{formMsg}</p>}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Project Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Campus Energy Optimizer"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Category</label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black bg-white"
                >
                  {CATEGORIES.filter((c) => c !== "All").map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800">Short Description *</label>
              <input
                required
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="One-sentence summary of what you are building"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Problem Statement</label>
                <textarea
                  rows={3}
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  placeholder="What problem does this project solve?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Proposed Solution</label>
                <textarea
                  rows={3}
                  value={proposedSolution}
                  onChange={(e) => setProposedSolution(e.target.value)}
                  placeholder="How will your team solve it?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Required Skills (comma-separated)</label>
                <input
                  value={requiredSkills}
                  onChange={(e) => setRequiredSkills(e.target.value)}
                  placeholder="React, Python, UI/UX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Technology Stack (comma-separated)</label>
                <input
                  value={techStack}
                  onChange={(e) => setTechStack(e.target.value)}
                  placeholder="Next.js, PostgreSQL, Docker"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Stage</label>
                <select
                  value={createStage}
                  onChange={(e) => setCreateStage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black bg-white"
                >
                  {STAGES.filter((s) => s !== "All").map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Team Size</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={teamSize}
                  onChange={(e) => setTeamSize(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black bg-white"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Deadline</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">GitHub Repository URL</label>
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">Demo URL</label>
                <input
                  type="url"
                  value={demoUrl}
                  onChange={(e) => setDemoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-black"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTab("discover")}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Creating..." : "Create Project"}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Search & Filters */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects by name or problem..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-black"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-black bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c === "All" ? "All Categories" : c}</option>
                  ))}
                </select>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-black bg-white"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>{s === "All" ? "All Stages" : s}</option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center justify-between">
                <span>{error}</span>
                <button type="button" onClick={loadProjects} className="underline font-bold cursor-pointer">Retry</button>
              </div>
            )}

            {loading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>Loading EdBuild projects...</span>
              </div>
            ) : projects.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <FolderGit2 className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-black">No projects found in this view</p>
                <p className="text-xs text-slate-500">Create a project or adjust your search filters.</p>
                <button
                  type="button"
                  onClick={() => setTab("create")}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {projects.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                          {p.stage}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">{p.category}</span>
                      </div>

                      <Link href={`/edbuild/projects/${p.id}`} className="block group">
                        <h3 className="text-base font-extrabold text-black group-hover:text-emerald-700">
                          {p.name}
                        </h3>
                      </Link>
                      <p className="text-xs text-slate-600 line-clamp-2">{p.short_description}</p>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span>Progress</span>
                          <span className="font-mono">{p.progress_pct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full bg-emerald-600" style={{ width: `${p.progress_pct}%` }} />
                        </div>
                      </div>

                      {p.required_skills?.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {p.required_skills.slice(0, 4).map((s) => (
                            <span key={s} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-medium">
                              {s}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">
                        {p.member_count}/{p.team_size} members
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleSave(p.id)}
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            p.is_saved ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-slate-200 text-slate-500"
                          }`}
                          title="Save project"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShare(p.id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 cursor-pointer"
                          title="Copy share link"
                        >
                          {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                        </button>
                        <Link
                          href={`/edbuild/projects/${p.id}`}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AuthGuard>
  );
}
