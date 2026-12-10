"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Users, MessageSquare, FolderKanban, Settings, Shield,
  Check, X, Trash2, Link2, Megaphone, Send, Plus, Loader2, AlertCircle, ExternalLink
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

interface SquadDetail {
  id: string;
  name: string;
  description: string;
  purpose: string;
  required_skills: string[];
  available_roles: string[];
  max_team_size: number;
  university_preference: string;
  collaboration_mode: string;
  visibility: string;
  owner_id: string;
  discussions: { id: string; authorName: string; text?: string; message?: string; createdAt: string }[];
  resources?: { id: string; title: string; url: string; addedBy: string }[];
  shared_resources?: { id: string; title: string; url: string; addedBy: string }[];
  announcements: { id: string; authorName: string; text: string; createdAt: string }[];
}

interface SquadMember {
  user_id: string;
  full_name: string;
  username: string;
  role: string;
  joined_at: string;
}

interface SquadApplication {
  id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_username: string;
  role_title: string;
  intro: string;
  skills: string[];
  portfolio_url?: string;
  status: string;
  created_at: string;
}

interface LinkedProject {
  id: string;
  name: string;
  category: string;
  stage: string;
  progress: number;
}

type WorkspaceTab = "overview" | "members" | "applications" | "discussions" | "projects" | "settings";

export default function SquadWorkspacePage() {
  return (
    <AuthGuard>
      <SquadWorkspaceContent />
    </AuthGuard>
  );
}

function SquadWorkspaceContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const squadId = params?.id;

  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [squad, setSquad] = useState<SquadDetail | null>(null);
  const [myRole, setMyRole] = useState<string | null>(null);
  const [members, setMembers] = useState<SquadMember[]>([]);
  const [applications, setApplications] = useState<SquadApplication[]>([]);
  const [linkedProjects, setLinkedProjects] = useState<LinkedProject[]>([]);
  const [myProjects, setMyProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Inputs
  const [announcementText, setAnnouncementText] = useState("");
  const [discussionMsg, setDiscussionMsg] = useState("");
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [linkProjectId, setLinkProjectId] = useState("");

  // Apply (for non-members)
  const [applyRole, setApplyRole] = useState("");
  const [applyIntro, setApplyIntro] = useState("");
  const [applying, setApplying] = useState(false);

  // Settings
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editVisibility, setEditVisibility] = useState("public");
  const [editMaxSize, setEditMaxSize] = useState(4);
  const [editRoles, setEditRoles] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadWorkspace = useCallback(async () => {
    if (!squadId) return;
    setLoading(true);
    setError(null);
    try {
      const [sqRes, projRes] = await Promise.all([
        fetch(`/api/edsquad/squads/${squadId}`, { credentials: "include" }),
        fetch("/api/edbuild/projects?scope=my", { credentials: "include" }),
      ]);
      const sqJson = await sqRes.json();
      if (!sqRes.ok) throw new Error(sqJson.error || "Failed to load squad");
      const s: SquadDetail = sqJson.squad;
      setSquad(s);
      setMyRole(sqJson.myRole || null);
      setMembers(sqJson.members || []);
      setApplications(sqJson.applications || []);
      setLinkedProjects(sqJson.linkedProjects || []);
      setEditName(s.name);
      setEditDesc(s.description);
      setEditVisibility(s.visibility);
      setEditMaxSize(s.max_team_size);
      setEditRoles((s.available_roles || []).join(", "));
      setApplyRole(s.available_roles?.[0] || "Member");

      if (projRes.ok) {
        const projJson = await projRes.json();
        setMyProjects((projJson.projects || []).map((p: { id: string; name: string }) => ({ id: p.id, name: p.name })));
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load squad workspace");
    } finally {
      setLoading(false);
    }
  }, [squadId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const isOwnerOrAdmin = myRole === "owner" || myRole === "admin";
  const isOwner = myRole === "owner";
  const isMember = Boolean(myRole);

  const patchSquad = async (payload: Record<string, unknown>, msg: string) => {
    const res = await fetch(`/api/edsquad/squads/${squadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Update failed");
    showToast(msg);
    await loadWorkspace();
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementText.trim()) return;
    try {
      await patchSquad({ announcement: announcementText.trim() }, "Announcement posted");
      setAnnouncementText("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discussionMsg.trim()) return;
    try {
      await patchSquad({ discussionMessage: discussionMsg.trim() }, "Message posted");
      setDiscussionMsg("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim() || !resUrl.trim()) return;
    try {
      await patchSquad({ resource: { title: resTitle.trim(), url: resUrl.trim() } }, "Resource shared");
      setResTitle("");
      setResUrl("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const handleApplicationDecision = async (appId: string, status: "accepted" | "rejected") => {
    try {
      const res = await fetch(`/api/edsquad/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update application");
      showToast(`Application ${status}`);
      await loadWorkspace();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Decision failed");
    }
  };

  const handleRoleChange = async (userId: string, role: "admin" | "member") => {
    try {
      const res = await fetch(`/api/edsquad/squads/${squadId}/members/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to change role");
      showToast("Role updated");
      await loadWorkspace();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Role update failed");
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!confirm("Remove this member from the squad?")) return;
    try {
      const res = await fetch(`/api/edsquad/squads/${squadId}/members/${userId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to remove member");
      showToast("Member removed");
      await loadWorkspace();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  };

  const handleLinkProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkProjectId) return;
    try {
      const res = await fetch(`/api/edsquad/squads/${squadId}/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ projectId: linkProjectId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to link project");
      showToast("Project linked & squad members synced");
      setLinkProjectId("");
      await loadWorkspace();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Link failed");
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    try {
      const res = await fetch(`/api/edsquad/squads/${squadId}/applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ roleTitle: applyRole, intro: applyIntro.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Application failed");
      showToast("Application submitted!");
      setApplyIntro("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setApplying(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await patchSquad(
        {
          name: editName.trim(),
          description: editDesc.trim(),
          visibility: editVisibility,
          maxTeamSize: Number(editMaxSize),
          availableRoles: editRoles.split(",").map((s) => s.trim()).filter(Boolean),
        },
        "Squad settings saved"
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteSquad = async () => {
    if (!confirm("Delete this squad permanently? This cannot be undone.")) return;
    const res = await fetch(`/api/edsquad/squads/${squadId}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      router.push("/squads");
    } else {
      const json = await res.json().catch(() => ({}));
      setError(json.error || "Delete failed");
    }
  };

  const sharedResources = squad?.resources || squad?.shared_resources || [];

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Link href="/squads" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-black mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to EdSquad
        </Link>

        {toast && <div className="mb-4 p-3 rounded-lg bg-emerald-600 text-white text-sm font-medium">{toast}</div>}
        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
          </div>
        ) : !squad ? (
          <div className="p-8 border border-slate-200 rounded-xl text-center">
            <p className="font-semibold">Squad not found or access denied.</p>
          </div>
        ) : (
          <>
            <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {squad.purpose}
                  </span>
                  <span className="text-xs text-slate-500 capitalize">{squad.visibility} · {squad.collaboration_mode}</span>
                </div>
                <h1 className="text-2xl font-bold text-black mt-2">{squad.name}</h1>
                <p className="text-sm text-slate-600 mt-1">{squad.description}</p>
              </div>
              <div className="text-sm text-slate-700 font-medium">
                {members.length} / {squad.max_team_size} Members
                {myRole && (
                  <span className="ml-2 px-2 py-0.5 text-xs rounded bg-slate-100 text-black capitalize">
                    {myRole}
                  </span>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              {(
                [
                  { key: "overview", label: "Overview", icon: Megaphone },
                  { key: "members", label: `Members (${members.length})`, icon: Users },
                  ...(isOwnerOrAdmin ? [{ key: "applications", label: `Applications (${applications.filter((a) => a.status === "pending").length})`, icon: Shield }] : []),
                  { key: "discussions", label: "Discussions & Resources", icon: MessageSquare },
                  { key: "projects", label: `Linked Projects (${linkedProjects.length})`, icon: FolderKanban },
                  ...(isOwnerOrAdmin ? [{ key: "settings", label: "Settings", icon: Settings }] : []),
                ] as { key: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    onClick={() => setTab(t.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      tab === t.key ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Overview */}
            {tab === "overview" && (
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="border border-slate-200 rounded-xl p-5">
                    <h2 className="font-bold text-black mb-3">Announcements</h2>
                    {isOwnerOrAdmin && (
                      <form onSubmit={handlePostAnnouncement} className="flex gap-2 mb-4">
                        <input
                          value={announcementText}
                          onChange={(e) => setAnnouncementText(e.target.value)}
                          placeholder="Post an announcement to your squad..."
                          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                        <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                          Post
                        </button>
                      </form>
                    )}
                    {(squad.announcements || []).length === 0 ? (
                      <p className="text-sm text-slate-500">No announcements yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {squad.announcements.map((a) => (
                          <div key={a.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                            <p className="text-sm text-black">{a.text}</p>
                            <p className="text-xs text-slate-500 mt-1">{a.authorName}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {!isMember && (
                    <form onSubmit={handleApply} className="border border-emerald-200 rounded-xl p-5 bg-emerald-50 space-y-3">
                      <h3 className="font-bold text-black">Apply to Join This Squad</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          value={applyRole}
                          onChange={(e) => setApplyRole(e.target.value)}
                          placeholder="Role"
                          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                        <input
                          required
                          value={applyIntro}
                          onChange={(e) => setApplyIntro(e.target.value)}
                          placeholder="Short intro about your skills..."
                          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={applying}
                        className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        {applying ? "Applying..." : "Submit Application"}
                      </button>
                    </form>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-xl p-5">
                    <h3 className="font-bold text-black text-sm mb-2">Required Skills</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(squad.required_skills || []).length === 0 ? (
                        <span className="text-xs text-slate-500">None listed</span>
                      ) : (
                        squad.required_skills.map((s) => (
                          <span key={s} className="px-2.5 py-0.5 text-xs bg-slate-100 text-slate-700 rounded">
                            {s}
                          </span>
                        ))
                      )}
                    </div>
                    <h3 className="font-bold text-black text-sm mt-4 mb-2">Open Roles</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(squad.available_roles || []).map((r) => (
                        <span key={r} className="px-2.5 py-0.5 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Members */}
            {tab === "members" && (
              <div className="mt-6 space-y-3">
                {members.map((m) => (
                  <div key={m.user_id} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
                    <div>
                      <Link href={`/u/${m.username}`} className="font-bold text-black hover:text-emerald-700">
                        {m.full_name}
                      </Link>
                      <p className="text-xs text-slate-500">@{m.username} · <span className="capitalize font-medium">{m.role}</span></p>
                    </div>
                    {isOwner && m.role !== "owner" && (
                      <div className="flex items-center gap-2">
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.user_id, e.target.value as "admin" | "member")}
                          className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="member">Member</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          onClick={() => handleRemoveMember(m.user_id)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Remove member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Applications */}
            {tab === "applications" && isOwnerOrAdmin && (
              <div className="mt-6 space-y-3">
                {applications.length === 0 ? (
                  <p className="text-sm text-slate-500">No applications yet.</p>
                ) : (
                  applications.map((app) => (
                    <div key={app.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-black">
                          {app.applicant_name} <span className="text-xs font-normal text-slate-500">@{app.applicant_username}</span>
                        </p>
                        <p className="text-xs text-emerald-700 font-semibold">Role: {app.role_title}</p>
                        <p className="text-sm text-slate-700 mt-1">{app.intro}</p>
                        {app.portfolio_url && (
                          <a href={app.portfolio_url} target="_blank" rel="noreferrer" className="text-xs text-emerald-700 underline inline-flex items-center gap-1 mt-1">
                            Portfolio <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {app.status === "pending" ? (
                          <>
                            <button
                              onClick={() => handleApplicationDecision(app.id, "accepted")}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept
                            </button>
                            <button
                              onClick={() => handleApplicationDecision(app.id, "rejected")}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        ) : (
                          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 capitalize">
                            {app.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Discussions & Resources */}
            {tab === "discussions" && (
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-slate-200 rounded-xl p-5">
                  <h2 className="font-bold text-black mb-3">Group Discussion</h2>
                  {isMember && (
                    <form onSubmit={handlePostDiscussion} className="flex gap-2 mb-4">
                      <input
                        value={discussionMsg}
                        onChange={(e) => setDiscussionMsg(e.target.value)}
                        placeholder="Share an update with your squad..."
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <button type="submit" className="px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  )}
                  <div className="space-y-2.5 max-h-96 overflow-y-auto">
                    {(squad.discussions || []).length === 0 ? (
                      <p className="text-sm text-slate-500">No messages yet.</p>
                    ) : (
                      squad.discussions.map((d) => (
                        <div key={d.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="text-xs font-semibold text-black">{d.authorName}</div>
                          <p className="text-sm text-slate-700 mt-0.5">{d.text || d.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-5">
                  <h2 className="font-bold text-black mb-3">Shared Resources</h2>
                  {isMember && (
                    <form onSubmit={handleAddResource} className="space-y-2 mb-4">
                      <input
                        value={resTitle}
                        onChange={(e) => setResTitle(e.target.value)}
                        placeholder="Resource title (e.g. Figma Design)"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={resUrl}
                          onChange={(e) => setResUrl(e.target.value)}
                          placeholder="https://..."
                          className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                        <button type="submit" className="px-3 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center gap-1">
                          <Plus className="w-4 h-4" /> Add
                        </button>
                      </div>
                    </form>
                  )}
                  <div className="space-y-2">
                    {sharedResources.length === 0 ? (
                      <p className="text-sm text-slate-500">No shared resources yet.</p>
                    ) : (
                      sharedResources.map((r) => (
                        <a
                          key={r.id}
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-3 rounded-lg border border-slate-200 flex items-center justify-between hover:border-emerald-500"
                        >
                          <div>
                            <div className="text-sm font-semibold text-black">{r.title}</div>
                            <div className="text-xs text-slate-500">Added by {r.addedBy}</div>
                          </div>
                          <ExternalLink className="w-4 h-4 text-emerald-600" />
                        </a>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Linked Projects */}
            {tab === "projects" && (
              <div className="mt-6 space-y-4">
                {isOwnerOrAdmin && myProjects.length > 0 && (
                  <form onSubmit={handleLinkProject} className="p-4 border border-slate-200 rounded-xl flex flex-col sm:flex-row gap-3">
                    <select
                      value={linkProjectId}
                      onChange={(e) => setLinkProjectId(e.target.value)}
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Select an EdBuild project to link...</option>
                      {myProjects.map((p: { id: string; name: string }) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                      <Link2 className="w-4 h-4" /> Link Project &amp; Sync Team
                    </button>
                  </form>
                )}

                {linkedProjects.length === 0 ? (
                  <p className="text-sm text-slate-500">No EdBuild projects linked to this squad yet.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {linkedProjects.map((p) => (
                      <Link
                        key={p.id}
                        href={`/edbuild/projects/${p.id}`}
                        className="p-4 rounded-xl border border-slate-200 hover:border-emerald-500 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-emerald-700">{p.category}</span>
                          <span className="text-xs text-slate-500">{p.stage} · {p.progress}%</span>
                        </div>
                        <h3 className="font-bold text-black mt-1">{p.name}</h3>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Settings */}
            {tab === "settings" && isOwnerOrAdmin && (
              <div className="mt-6 max-w-2xl space-y-6">
                <form onSubmit={handleSaveSettings} className="border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-bold text-black">Squad Settings</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                    <textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Max Team Size</label>
                      <input type="number" min={2} max={25} value={editMaxSize} onChange={(e) => setEditMaxSize(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Visibility</label>
                      <select value={editVisibility} onChange={(e) => setEditVisibility(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                        <option value="public">Public</option>
                        <option value="private">Private</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Open Roles (comma-separated)</label>
                    <input value={editRoles} onChange={(e) => setEditRoles(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                  </div>
                  <button type="submit" disabled={savingSettings} className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                    {savingSettings ? "Saving..." : "Save Changes"}
                  </button>
                </form>

                {isOwner && (
                  <div className="border border-red-200 rounded-xl p-5 bg-red-50 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-red-900 text-sm">Delete Squad</h3>
                      <p className="text-xs text-red-700">Permanently removes this squad, memberships, and applications.</p>
                    </div>
                    <button onClick={handleDeleteSquad} className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700">
                      Delete Squad
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
