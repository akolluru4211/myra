"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

const STAGES = ["Idea", "Planning", "Team Formation", "Development", "Testing", "Prototype", "Launch"];
const KANBAN_COLS = [
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "in_review", label: "In Review" },
  { id: "completed", label: "Completed" },
];

export default function EdBuildProjectWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params?.id as string;

  const [tab, setTab] = useState<
    "overview" | "team" | "tasks" | "milestones" | "resources" | "feedback" | "activity" | "settings"
  >("overview");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Task form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");
  const [taskAssignee, setTaskAssignee] = useState("");

  // Milestone form
  const [msTitle, setMsTitle] = useState("");

  // Resource form
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");

  // Feedback form
  const [fbType, setFbType] = useState("product_idea");
  const [fbContent, setFbContent] = useState("");
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  // Join application form
  const [applyRole, setApplyRole] = useState("Full-Stack Developer");
  const [applyIntro, setApplyIntro] = useState("");
  const [applyMsg, setApplyMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/edbuild/projects/${projectId}`, { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || "Unable to load project workspace.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while loading workspace.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const res = await fetch(`/api/edbuild/projects/${projectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ title: taskTitle, priority: taskPriority, assigneeId: taskAssignee || null }),
    });
    if (res.ok) {
      setTaskTitle("");
      await loadWorkspace();
    }
  };

  const handleMoveTask = async (taskId: string, status: string) => {
    const res = await fetch(`/api/edbuild/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleDeleteTask = async (taskId: string) => {
    const res = await fetch(`/api/edbuild/tasks/${taskId}`, { method: "DELETE", credentials: "include" });
    if (res.ok) await loadWorkspace();
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    const res = await fetch(`/api/edbuild/projects/${projectId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ title: msTitle }),
    });
    if (res.ok) {
      setMsTitle("");
      await loadWorkspace();
    }
  };

  const handleToggleMilestone = async (milestoneId: string, completed: boolean) => {
    const res = await fetch(`/api/edbuild/projects/${projectId}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ milestoneId, completed }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/edbuild/projects/${projectId}/resources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ title: resTitle, url: resUrl }),
    });
    if (res.ok) {
      setResTitle("");
      setResUrl("");
      await loadWorkspace();
    }
  };

  const handlePostFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbContent.trim()) return;
    const res = await fetch(`/api/edbuild/projects/${projectId}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ feedbackType: fbType, content: fbContent }),
    });
    if (res.ok) {
      setFbContent("");
      await loadWorkspace();
    }
  };

  const handleFeedbackAction = async (feedbackId: string, payload: Record<string, any>) => {
    const res = await fetch(`/api/edbuild/projects/${projectId}/feedback`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ feedbackId, ...payload }),
    });
    if (res.ok) {
      setReplyMap((prev) => ({ ...prev, [feedbackId]: "" }));
      await loadWorkspace();
    }
  };

  const handleApplyJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyMsg(null);
    const res = await fetch(`/api/edbuild/projects/${projectId}/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ roleTitle: applyRole, intro: applyIntro }),
    });
    const json = await res.json().catch(() => ({}));
    setApplyMsg(res.ok ? "Application submitted to project owner." : json.error || "Failed to apply.");
  };

  const handleReviewApp = async (applicationId: string, status: "accepted" | "rejected") => {
    const res = await fetch(`/api/edbuild/projects/${projectId}/applications`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ applicationId, status }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleUpdateProject = async (payload: Record<string, any>) => {
    const res = await fetch(`/api/edbuild/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleDeleteProject = async () => {
    if (!window.confirm("Delete this project permanently? This cannot be undone.")) return;
    const res = await fetch(`/api/edbuild/projects/${projectId}`, { method: "DELETE", credentials: "include" });
    if (res.ok) router.push("/edbuild");
  };

  if (loading) {
    return (
      <AuthGuard>
        <div className="min-h-[60vh] flex items-center justify-center gap-2 text-xs text-slate-600 bg-white">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Loading project workspace...</span>
        </div>
      </AuthGuard>
    );
  }

  if (error || !data?.project) {
    return (
      <AuthGuard>
        <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-4 bg-white text-black">
          <p className="text-sm font-bold text-rose-700">{error || "Project not found"}</p>
          <Link href="/edbuild" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-block">
            Back to EdBuild
          </Link>
        </div>
      </AuthGuard>
    );
  }

  const { project, myRole, members = [], tasks = [], milestones = [], feedback = [], resources = [], activity = [], applications = [] } = data;
  const isMember = Boolean(myRole);
  const isOwnerOrAdmin = myRole === "owner" || myRole === "admin";

  return (
    <AuthGuard>
      <div className="min-h-screen bg-white text-black font-sans py-6 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <Link href="/edbuild" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-black">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All EdBuild Projects</span>
            </Link>
            <h1 className="text-2xl font-black text-black">{project.name}</h1>
            <p className="text-xs text-slate-600">{project.short_description}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {project.stage} · {project.progress_pct}%
            </span>
            {project.github_url && (
              <a href={project.github_url} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold inline-flex items-center gap-1">
                <span>GitHub</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Workspace Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
          {[
            { id: "overview", label: "Overview" },
            { id: "team", label: `Team (${members.length}/${project.team_size})` },
            ...(isMember ? [{ id: "tasks", label: `Kanban (${tasks.length})` }] : []),
            { id: "milestones", label: `Milestones (${milestones.length})` },
            ...(isMember ? [{ id: "resources", label: `Resources (${resources.length})` }] : []),
            { id: "feedback", label: `Feedback (${feedback.length})` },
            ...(isMember ? [{ id: "activity", label: "Activity" }] : []),
            ...(isOwnerOrAdmin ? [{ id: "settings", label: "Settings" }] : []),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                tab === t.id ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-sm font-extrabold text-black">Problem Statement</h2>
                <p className="text-xs text-slate-700 whitespace-pre-wrap">{project.problem_statement || "Not specified yet."}</p>
                <h2 className="text-sm font-extrabold text-black pt-2">Proposed Solution</h2>
                <p className="text-xs text-slate-700 whitespace-pre-wrap">{project.proposed_solution || "Not specified yet."}</p>
              </div>
            </div>
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-black">Tech &amp; Skills</h3>
                <div className="flex flex-wrap gap-1.5">
                  {[...(project.tech_stack || []), ...(project.required_skills || [])].map((s: string) => (
                    <span key={s} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-medium">{s}</span>
                  ))}
                </div>
              </div>
              {!isMember && (
                <form onSubmit={handleApplyJoin} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-black">Request to Join Team</h3>
                  <input
                    value={applyRole}
                    onChange={(e) => setApplyRole(e.target.value)}
                    placeholder="Role (e.g. Backend Developer)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <textarea
                    rows={2}
                    value={applyIntro}
                    onChange={(e) => setApplyIntro(e.target.value)}
                    placeholder="Short intro & relevant skills"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <button type="submit" className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                    Send Join Request
                  </button>
                  {applyMsg && <p className="text-xs text-slate-700">{applyMsg}</p>}
                </form>
              )}
            </div>
          </div>
        )}

        {tab === "team" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {members.map((m: any) => (
                <div key={m.user_id} className="rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-black">{m.name || "Member"}</p>
                    <p className="text-xs text-slate-500">{m.contribution_summary || m.headline || m.role}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-mono uppercase">{m.role}</span>
                </div>
              ))}
            </div>
            {isOwnerOrAdmin && applications.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-black">Join Requests</h3>
                {applications.map((a: any) => (
                  <div key={a.id} className="rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-black">{a.applicant_name || "Applicant"} — {a.role_title}</p>
                      <p className="text-xs text-slate-600">{a.intro}</p>
                    </div>
                    {a.status === "pending" ? (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleReviewApp(a.id, "accepted")} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">Accept</button>
                        <button type="button" onClick={() => handleReviewApp(a.id, "rejected")} className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">Reject</button>
                      </div>
                    ) : (
                      <span className="text-xs font-mono uppercase text-slate-500">{a.status}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "tasks" && isMember && (
          <div className="space-y-5">
            <form onSubmit={handleCreateTask} className="flex flex-wrap gap-2 items-center">
              <input
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add a Kanban task..."
                className="flex-1 min-w-0 w-full sm:min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs text-black"
              />
              <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
              <select value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                <option value="">Unassigned</option>
                {members.map((m: any) => (
                  <option key={m.user_id} value={m.user_id}>{m.name || m.user_id}</option>
                ))}
              </select>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Task</span>
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {KANBAN_COLS.map((col) => {
                const colTasks = tasks.filter((t: any) => t.status === col.id);
                return (
                  <div key={col.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-extrabold text-black">
                      <span>{col.label}</span>
                      <span className="font-mono text-slate-500">{colTasks.length}</span>
                    </div>
                    {colTasks.map((t: any) => (
                      <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-black">{t.title}</p>
                          <button type="button" onClick={() => handleDeleteTask(t.id)} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span className="uppercase font-mono">{t.priority}</span>
                          <span>{t.assignee_name || "Unassigned"}</span>
                        </div>
                        <select
                          value={t.status}
                          onChange={(e) => handleMoveTask(t.id, e.target.value)}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 text-[11px] bg-white"
                        >
                          {KANBAN_COLS.map((opt) => (
                            <option key={opt.id} value={opt.id}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "milestones" && (
          <div className="space-y-4">
            {isMember && (
              <form onSubmit={handleCreateMilestone} className="flex gap-2">
                <input
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="Add milestone (e.g. MVP Prototype Demo)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs text-black"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">Add Milestone</button>
              </form>
            )}
            <div className="space-y-2">
              {milestones.map((ms: any) => (
                <div key={ms.id} className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className={`w-4 h-4 ${ms.completed ? "text-emerald-600" : "text-slate-300"}`} />
                    <span className={`text-xs font-bold ${ms.completed ? "line-through text-slate-400" : "text-black"}`}>{ms.title}</span>
                  </div>
                  {isMember && (
                    <button
                      type="button"
                      onClick={() => handleToggleMilestone(ms.id, !ms.completed)}
                      className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      {ms.completed ? "Reopen" : "Complete"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "resources" && isMember && (
          <div className="space-y-4">
            <form onSubmit={handleAddResource} className="flex flex-wrap gap-2">
              <input value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder="Resource title" className="px-3 py-2 rounded-xl border border-slate-300 text-xs" />
              <input value={resUrl} onChange={(e) => setResUrl(e.target.value)} placeholder="https://..." className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">Add Resource</button>
            </form>
            {resources.map((r: any) => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-bold text-emerald-700 hover:underline">{r.title}</a>
                <span className="text-slate-500">Added by {r.added_by_name || "Member"}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "feedback" && (
          <div className="space-y-4">
            <form onSubmit={handlePostFeedback} className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap gap-2 items-center">
                <select value={fbType} onChange={(e) => setFbType(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white">
                  <option value="product_idea">Product Idea</option>
                  <option value="ui_design">UI Design</option>
                  <option value="prototype">Prototype</option>
                  <option value="technical">Technical Decision</option>
                  <option value="research">Research Concept</option>
                  <option value="startup_validation">Startup Validation</option>
                </select>
                <span className="text-xs text-slate-500">Provide constructive feedback for the team</span>
              </div>
              <textarea
                rows={2}
                value={fbContent}
                onChange={(e) => setFbContent(e.target.value)}
                placeholder="Share feedback..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">Post Feedback</button>
            </form>

            {feedback.map((f: any) => (
              <div key={f.id} className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-black">{f.author_name || "Reviewer"} · {f.feedback_type.replace(/_/g, " ")}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${f.status === "resolved" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                    {f.status}{f.is_helpful ? " · helpful" : ""}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{f.content}</p>
                {Array.isArray(f.replies) && f.replies.length > 0 && (
                  <div className="pl-3 border-l-2 border-slate-200 space-y-1">
                    {f.replies.map((rep: any) => (
                      <p key={rep.id} className="text-xs text-slate-600">{rep.text}</p>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    value={replyMap[f.id] || ""}
                    onChange={(e) => setReplyMap((prev) => ({ ...prev, [f.id]: e.target.value }))}
                    placeholder="Write a reply..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                  <button type="button" onClick={() => handleFeedbackAction(f.id, { reply: replyMap[f.id] })} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer">Reply</button>
                  {isOwnerOrAdmin && (
                    <>
                      <button type="button" onClick={() => handleFeedbackAction(f.id, { isHelpful: !f.is_helpful })} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">
                        {f.is_helpful ? "Unmark Helpful" : "Mark Helpful"}
                      </button>
                      <button type="button" onClick={() => handleFeedbackAction(f.id, { status: f.status === "resolved" ? "open" : "resolved" })} className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer">
                        {f.status === "resolved" ? "Reopen" : "Resolve"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "activity" && isMember && (
          <div className="space-y-2">
            {activity.map((a: any) => (
              <div key={a.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs">
                <span><strong>{a.actor_name || "Member"}</strong> · {a.action}</span>
                <span className="font-mono text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "settings" && isOwnerOrAdmin && (
          <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-black">Lifecycle Stage &amp; Portfolio</h2>
            <div className="flex flex-wrap gap-2">
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleUpdateProject({ stage: st })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    project.stage === st ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleUpdateProject({ isPublishedToPortfolio: true })}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                {project.is_published_to_portfolio ? "Published to Portfolio" : "Publish to Portfolio"}
              </button>
              {myRole === "owner" && (
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  className="px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                >
                  Delete Project
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
