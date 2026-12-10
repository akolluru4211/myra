"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users, Plus, Search, Sparkles, Bell, Check, X, ArrowRight,
  MapPin, Shield, Briefcase, ExternalLink, RefreshCw, AlertCircle,
  Loader2, CheckCircle2, Clock, UserPlus
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

const SQUAD_PURPOSES = [
  "Hackathon",
  "Startup",
  "Academic Project",
  "Research Paper",
  "Coding Competition",
  "Open Source",
  "Study Group",
] as const;

interface Squad {
  id: string;
  name: string;
  description: string;
  purpose: string;
  required_skills: string[];
  available_roles: string[];
  max_team_size: number;
  member_count: number;
  university_preference: string;
  collaboration_mode: string;
  visibility: string;
  linked_project_id: string | null;
  linked_project_name?: string | null;
  owner_id: string;
  owner_name?: string;
  my_role?: string;
  created_at: string;
}

interface Recommendation {
  id: string;
  full_name: string;
  username: string;
  avatar_url?: string;
  university?: string;
  bio?: string;
  skills: string[];
  interests: string[];
  preferred_roles: string[];
  availability?: string;
  matchScore: number;
}

interface ApplicationItem {
  id: string;
  squad_id: string;
  squad_name: string;
  role_title: string;
  intro: string;
  status: string;
  created_at: string;
}

interface InvitationItem {
  id: string;
  squad_id: string;
  squad_name: string;
  inviter_name: string;
  role_title: string;
  message: string;
  status: string;
  created_at: string;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  is_read: boolean;
  created_at: string;
}

interface AiAdvice {
  missingSkills: string[];
  suggestedRoles: string[];
  recruitmentPitch: string;
  collaborationTips: string[];
}

type TabKey = "discover" | "my" | "applications" | "invitations" | "teammates" | "create";

export default function EdSquadPage() {
  return (
    <AuthGuard>
      <EdSquadContent />
    </AuthGuard>
  );
}

function EdSquadContent() {
  const [activeTab, setActiveTab] = useState<TabKey>("discover");
  const [squads, setSquads] = useState<Squad[]>([]);
  const [mySquads, setMySquads] = useState<Squad[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [myProjects, setMyProjects] = useState<{ id: string; name: string }[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [purposeFilter, setPurposeFilter] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [recSkillFilter, setRecSkillFilter] = useState("");
  const [recUniFilter, setRecUniFilter] = useState("");

  // Quick Apply modal
  const [applyTarget, setApplyTarget] = useState<Squad | null>(null);
  const [applyRole, setApplyRole] = useState("");
  const [applyIntro, setApplyIntro] = useState("");
  const [applySkills, setApplySkills] = useState("");
  const [applyPortfolio, setApplyPortfolio] = useState("");
  const [submittingApply, setSubmittingApply] = useState(false);

  // Quick Invite modal
  const [inviteTarget, setInviteTarget] = useState<Recommendation | null>(null);
  const [inviteSquadId, setInviteSquadId] = useState("");
  const [inviteRole, setInviteRole] = useState("Member");
  const [inviteMessage, setInviteMessage] = useState("");
  const [submittingInvite, setSubmittingInvite] = useState(false);

  // Create Squad form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [purpose, setPurpose] = useState<string>(SQUAD_PURPOSES[0]);
  const [requiredSkillsText, setRequiredSkillsText] = useState("");
  const [availableRolesText, setAvailableRolesText] = useState("Frontend Developer, Backend Developer");
  const [maxTeamSize, setMaxTeamSize] = useState(4);
  const [universityPreference, setUniversityPreference] = useState("");
  const [collaborationMode, setCollaborationMode] = useState("Remote");
  const [visibility, setVisibility] = useState("public");
  const [linkedProjectId, setLinkedProjectId] = useState("");
  const [creating, setCreating] = useState(false);

  // AI Advisor
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAdvice, setAiAdvice] = useState<AiAdvice | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=6", { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        setNotifications(json.notifications || []);
      }
    } catch {
      // non-fatal
    }
  }, []);

  const loadSquads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ scope: "discover" });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (purposeFilter) params.set("purpose", purposeFilter);
      if (skillFilter) params.set("skill", skillFilter);

      const [discRes, myRes, actRes, projRes] = await Promise.all([
        fetch(`/api/edsquad/squads?${params.toString()}`, { credentials: "include" }),
        fetch("/api/edsquad/squads?scope=my", { credentials: "include" }),
        fetch("/api/edsquad/my-activity", { credentials: "include" }),
        fetch("/api/edbuild/projects?scope=my", { credentials: "include" }),
      ]);

      const discJson = await discRes.json();
      const myJson = await myRes.json();
      const actJson = await actRes.json();
      const projJson = await projRes.json();

      if (!discRes.ok) throw new Error(discJson.error || "Failed to load squads");
      setSquads(discJson.squads || []);
      setMySquads(myJson.squads || []);
      setApplications(actJson.applications || []);
      setInvitations(actJson.invitations || []);
      setMyProjects((projJson.projects || []).map((p: { id: string; name: string }) => ({ id: p.id, name: p.name })));
      if ((myJson.squads || []).length > 0 && !inviteSquadId) {
        setInviteSquadId(myJson.squads[0].id);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unable to load EdSquad data");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, purposeFilter, skillFilter, inviteSquadId]);

  const loadRecommendations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (recSkillFilter) params.set("skills", recSkillFilter);
      if (recUniFilter) params.set("university", recUniFilter);
      const res = await fetch(`/api/edsquad/recommendations?${params.toString()}`, {
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setRecommendations(json.recommendations || []);
      }
    } catch {
      // ignore
    }
  }, [recSkillFilter, recUniFilter]);

  useEffect(() => {
    loadSquads();
    loadNotifications();
  }, [loadSquads, loadNotifications]);

  useEffect(() => {
    if (activeTab === "teammates") {
      loadRecommendations();
    }
  }, [activeTab, loadRecommendations]);

  const handleMarkNotificationsRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ markAllRead: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const handleCreateSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      setError("Squad name and description are required.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/edsquad/squads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          purpose,
          requiredSkills: requiredSkillsText.split(",").map((s) => s.trim()).filter(Boolean),
          availableRoles: availableRolesText.split(",").map((s) => s.trim()).filter(Boolean),
          maxTeamSize: Number(maxTeamSize),
          universityPreference: universityPreference.trim(),
          collaborationMode,
          visibility,
          linkedProjectId: linkedProjectId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create squad");
      showToast("Squad created!");
      setName("");
      setDescription("");
      setRequiredSkillsText("");
      setAiAdvice(null);
      await loadSquads();
      setActiveTab("my");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create squad");
    } finally {
      setCreating(false);
    }
  };

  const handleAskAi = async () => {
    if (!name.trim()) {
      setAiError("Enter a squad name first so Myra AI can advise on roles and skills.");
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/edsquad/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          squadName: name.trim(),
          purpose,
          currentSkills: requiredSkillsText.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI service unavailable");
      setAiAdvice(json.data);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : "AI request failed");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    setSubmittingApply(true);
    setError(null);
    try {
      const res = await fetch(`/api/edsquad/squads/${applyTarget.id}/applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          roleTitle: applyRole || applyTarget.available_roles[0] || "Member",
          intro: applyIntro.trim(),
          skills: applySkills.split(",").map((s) => s.trim()).filter(Boolean),
          portfolioUrl: applyPortfolio.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Application failed");
      showToast(`Applied to ${applyTarget.name}`);
      setApplyTarget(null);
      setApplyIntro("");
      setApplySkills("");
      setApplyPortfolio("");
      await loadSquads();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit application");
    } finally {
      setSubmittingApply(false);
    }
  };

  const handleWithdrawApplication = async (appId: string) => {
    try {
      const res = await fetch(`/api/edsquad/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "withdrawn" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not withdraw");
      showToast("Application withdrawn");
      await loadSquads();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const handleRespondInvitation = async (invId: string, status: "accepted" | "declined") => {
    try {
      const res = await fetch(`/api/edsquad/invitations/${invId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update invitation");
      showToast(status === "accepted" ? "Joined squad!" : "Invitation declined");
      await loadSquads();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteTarget || !inviteSquadId) return;
    setSubmittingInvite(true);
    try {
      const res = await fetch(`/api/edsquad/squads/${inviteSquadId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          inviteeId: inviteTarget.id,
          roleTitle: inviteRole.trim() || "Member",
          message: inviteMessage.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send invite");
      showToast(`Invited ${inviteTarget.full_name}`);
      setInviteTarget(null);
      setInviteMessage("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invite failed");
    } finally {
      setSubmittingInvite(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const pendingInviteCount = invitations.filter((i) => i.status === "pending").length;

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-black">EdSquad</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Discover teammates, form squads, and connect directly to EdBuild project workspaces.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/edbuild"
              className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg text-black hover:bg-slate-50 transition-colors"
            >
              Open EdBuild
            </Link>
            <button
              onClick={() => setActiveTab("create")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Squad
            </button>
          </div>
        </div>

        {/* Notifications banner if unread */}
        {unreadCount > 0 && (
          <div className="mt-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2 text-sm text-black">
              <Bell className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold">{unreadCount} unread notification{unreadCount > 1 ? "s" : ""}:</span>{" "}
                <span>{notifications.find((n) => !n.is_read)?.title}</span>
              </div>
            </div>
            <button
              onClick={handleMarkNotificationsRead}
              className="text-xs font-semibold text-emerald-700 hover:underline self-end sm:self-center"
            >
              Mark all read
            </button>
          </div>
        )}

        {/* Toast & Error */}
        {toast && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-600 text-white text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast}
          </div>
        )}
        {error && (
          <div className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </span>
            <button onClick={loadSquads} className="inline-flex items-center gap-1 font-semibold hover:underline">
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { key: "discover", label: "Discover" },
              { key: "my", label: `My Squads (${mySquads.length})` },
              { key: "applications", label: `Applications (${applications.length})` },
              { key: "invitations", label: `Invitations${pendingInviteCount ? ` (${pendingInviteCount})` : ""}` },
              { key: "teammates", label: "Find Teammates" },
              { key: "create", label: "Create Squad" },
            ] as { key: TabKey; label: string }[]
          ).map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === t.key
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab: Discover */}
        {activeTab === "discover" && (
          <section className="mt-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search squads..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <select
                value={purposeFilter}
                onChange={(e) => setPurposeFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">All Purposes</option>
                {SQUAD_PURPOSES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <input
                type="text"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Filter by skill (e.g. React, Python)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-52 rounded-xl border border-slate-200 bg-slate-50 animate-pulse" />
                ))}
              </div>
            ) : squads.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl">
                <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-medium text-black">No matching squads found</p>
                <p className="text-sm text-slate-500 mt-1">Adjust your filters or create a new squad.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {squads.map((sq) => {
                  const isMember = mySquads.some((m) => m.id === sq.id);
                  const isFull = sq.member_count >= sq.max_team_size;
                  return (
                    <div key={sq.id} className="rounded-xl border border-slate-200 p-5 flex flex-col justify-between bg-white hover:border-emerald-500 transition-colors">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {sq.purpose}
                          </span>
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            {sq.member_count}/{sq.max_team_size}
                          </span>
                        </div>
                        <Link href={`/squads/${sq.id}`} className="block mt-3 text-lg font-bold text-black hover:text-emerald-700">
                          {sq.name}
                        </Link>
                        <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">{sq.description}</p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {(sq.required_skills || []).slice(0, 4).map((s) => (
                            <span key={s} className="px-2 py-0.5 text-xs bg-slate-100 text-slate-700 rounded">
                              {s}
                            </span>
                          ))}
                        </div>

                        <div className="mt-3 text-xs text-slate-500 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5" />
                            <span>{sq.collaboration_mode}{sq.university_preference ? ` · ${sq.university_preference}` : ""}</span>
                          </div>
                          {sq.available_roles?.length > 0 && (
                            <div className="flex items-center gap-1.5">
                              <Briefcase className="w-3.5 h-3.5" />
                              <span className="truncate">Open: {sq.available_roles.join(", ")}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <Link
                          href={`/squads/${sq.id}`}
                          className="text-sm font-semibold text-black hover:text-emerald-700 inline-flex items-center gap-1"
                        >
                          Workspace <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                        {isMember ? (
                          <span className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 text-slate-700">
                            Joined
                          </span>
                        ) : (
                          <button
                            disabled={isFull}
                            onClick={() => {
                              setApplyTarget(sq);
                              setApplyRole(sq.available_roles?.[0] || "Member");
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
                          >
                            {isFull ? "Full" : "Apply"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab: My Squads */}
        {activeTab === "my" && (
          <section className="mt-6">
            {mySquads.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl">
                <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-medium text-black">You are not in any squads yet</p>
                <button
                  onClick={() => setActiveTab("create")}
                  className="mt-3 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Create Your First Squad
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {mySquads.map((sq) => (
                  <div key={sq.id} className="rounded-xl border border-slate-200 p-5 bg-white flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {sq.my_role || "Member"}
                        </span>
                        <span className="text-xs text-slate-500">
                          {sq.member_count}/{sq.max_team_size} members
                        </span>
                      </div>
                      <h3 className="mt-3 text-lg font-bold text-black">{sq.name}</h3>
                      <p className="mt-1 text-sm text-slate-600 line-clamp-2">{sq.description}</p>
                      <p className="mt-2 text-xs text-slate-500">{sq.purpose} · {sq.visibility}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <Link
                        href={`/squads/${sq.id}`}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
                      >
                        Open Workspace <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                      {sq.linked_project_id && (
                        <Link
                          href={`/edbuild/projects/${sq.linked_project_id}`}
                          className="text-xs font-medium text-slate-600 hover:text-black underline"
                        >
                          Linked Project
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Applications */}
        {activeTab === "applications" && (
          <section className="mt-6 space-y-3">
            {applications.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl">
                <Clock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-medium text-black">No squad applications submitted</p>
              </div>
            ) : (
              applications.map((app) => (
                <div key={app.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <Link href={`/squads/${app.squad_id}`} className="font-bold text-black hover:text-emerald-700">
                      {app.squad_name}
                    </Link>
                    <p className="text-sm text-slate-600">Role: {app.role_title}</p>
                    {app.intro && <p className="text-xs text-slate-500 mt-1">{app.intro}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-1 text-xs font-semibold rounded-full capitalize ${
                        app.status === "accepted"
                          ? "bg-emerald-100 text-emerald-800"
                          : app.status === "rejected"
                          ? "bg-red-100 text-red-800"
                          : app.status === "withdrawn"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {app.status}
                    </span>
                    {app.status === "pending" && (
                      <button
                        onClick={() => handleWithdrawApplication(app.id)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Tab: Invitations */}
        {activeTab === "invitations" && (
          <section className="mt-6 space-y-3">
            {invitations.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl">
                <UserPlus className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-medium text-black">No squad invitations yet</p>
              </div>
            ) : (
              invitations.map((inv) => (
                <div key={inv.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <Link href={`/squads/${inv.squad_id}`} className="font-bold text-black hover:text-emerald-700">
                      {inv.squad_name}
                    </Link>
                    <p className="text-sm text-slate-600">
                      Invited by {inv.inviter_name} for <span className="font-medium">{inv.role_title}</span>
                    </p>
                    {inv.message && <p className="text-xs text-slate-500 mt-1">{inv.message}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {inv.status === "pending" ? (
                      <>
                        <button
                          onClick={() => handleRespondInvitation(inv.id, "accepted")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept
                        </button>
                        <button
                          onClick={() => handleRespondInvitation(inv.id, "declined")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                        >
                          <X className="w-3.5 h-3.5" /> Decline
                        </button>
                      </>
                    ) : (
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 capitalize">
                        {inv.status}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Tab: Find Teammates */}
        {activeTab === "teammates" && (
          <section className="mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
              <input
                type="text"
                value={recSkillFilter}
                onChange={(e) => setRecSkillFilter(e.target.value)}
                placeholder="Match skills (comma-separated, e.g. React, ML)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={recUniFilter}
                  onChange={(e) => setRecUniFilter(e.target.value)}
                  placeholder="University filter"
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  onClick={loadRecommendations}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Match
                </button>
              </div>
            </div>

            {recommendations.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-300 rounded-xl">
                <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-medium text-black">No public student profiles matched</p>
                <p className="text-sm text-slate-500 mt-1">Only verified students with public profiles appear here.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {recommendations.map((student) => (
                  <div key={student.id} className="rounded-xl border border-slate-200 p-5 bg-white flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-black">{student.full_name}</h3>
                          <p className="text-xs text-slate-500">@{student.username}</p>
                        </div>
                        <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700">
                          {student.matchScore} match
                        </span>
                      </div>
                      {student.university && (
                        <p className="text-xs text-slate-600 mt-2">{student.university}</p>
                      )}
                      {student.bio && <p className="text-sm text-slate-600 mt-2 line-clamp-2">{student.bio}</p>}
                      <div className="mt-3 flex flex-wrap gap-1">
                        {student.skills.slice(0, 5).map((s) => (
                          <span key={s} className="px-2 py-0.5 text-xs bg-slate-100 text-slate-700 rounded">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <Link href={`/u/${student.username}`} className="text-xs font-semibold text-slate-600 hover:text-black">
                        View Profile
                      </Link>
                      {mySquads.length > 0 && (
                        <button
                          onClick={() => setInviteTarget(student)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          Invite to Squad
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Create Squad */}
        {activeTab === "create" && (
          <section className="mt-6 max-w-3xl">
            <form onSubmit={handleCreateSquad} className="space-y-4 border border-slate-200 rounded-xl p-6 bg-white">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-black">Create a New Squad</h2>
                <button
                  type="button"
                  onClick={handleAskAi}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Myra AI Squad Advisor
                </button>
              </div>

              {aiError && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs">{aiError}</div>
              )}

              {aiAdvice && (
                <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 space-y-2 text-sm">
                  <div className="font-semibold text-emerald-900">Myra AI Suggestions (review &amp; apply)</div>
                  <p className="text-slate-700"><strong>Pitch:</strong> {aiAdvice.recruitmentPitch}</p>
                  <p className="text-slate-700"><strong>Missing Skills:</strong> {aiAdvice.missingSkills.join(", ")}</p>
                  <p className="text-slate-700"><strong>Suggested Roles:</strong> {aiAdvice.suggestedRoles.join(", ")}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (aiAdvice.missingSkills.length) {
                        setRequiredSkillsText((prev) =>
                          Array.from(new Set([...prev.split(",").map((s) => s.trim()).filter(Boolean), ...aiAdvice.missingSkills])).join(", ")
                        );
                      }
                      if (aiAdvice.suggestedRoles.length) {
                        setAvailableRolesText(aiAdvice.suggestedRoles.join(", "));
                      }
                      if (!description.trim() && aiAdvice.recruitmentPitch) {
                        setDescription(aiAdvice.recruitmentPitch);
                      }
                    }}
                    className="px-3 py-1 text-xs font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    Apply Suggestions
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Squad Name *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. HealthTech Builders"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose *</label>
                  <select
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {SQUAD_PURPOSES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What are you building or preparing for?"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Required Skills (comma-separated)</label>
                  <input
                    value={requiredSkillsText}
                    onChange={(e) => setRequiredSkillsText(e.target.value)}
                    placeholder="TypeScript, Next.js, Postgres"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Open Roles (comma-separated)</label>
                  <input
                    value={availableRolesText}
                    onChange={(e) => setAvailableRolesText(e.target.value)}
                    placeholder="Frontend Developer, UI/UX Designer"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Max Team Size</label>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    value={maxTeamSize}
                    onChange={(e) => setMaxTeamSize(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Collaboration Mode</label>
                  <select
                    value={collaborationMode}
                    onChange={(e) => setCollaborationMode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="Remote">Remote</option>
                    <option value="In-person">In-person</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">University Preference (optional)</label>
                  <input
                    value={universityPreference}
                    onChange={(e) => setUniversityPreference(e.target.value)}
                    placeholder="Any university or specific campus"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Link EdBuild Project (optional)</label>
                  <select
                    value={linkedProjectId}
                    onChange={(e) => setLinkedProjectId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">None</option>
                    {myProjects.map((p: { id: string; name: string }) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  {creating ? "Creating Squad..." : "Create Squad"}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      {/* Apply Modal */}
      {applyTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitApplication} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-black">Apply to {applyTarget.name}</h3>
              <button type="button" onClick={() => setApplyTarget(null)} className="text-slate-400 hover:text-black">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <input
                required
                value={applyRole}
                onChange={(e) => setApplyRole(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Short Introduction *</label>
              <textarea
                required
                rows={3}
                value={applyIntro}
                onChange={(e) => setApplyIntro(e.target.value)}
                placeholder="Why are you a great fit?"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Relevant Skills</label>
              <input
                value={applySkills}
                onChange={(e) => setApplySkills(e.target.value)}
                placeholder="React, Node.js"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Portfolio URL (optional)</label>
              <input
                type="url"
                value={applyPortfolio}
                onChange={(e) => setApplyPortfolio(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApplyTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingApply}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submittingApply ? "Submitting..." : "Submit Application"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invite Modal */}
      {inviteTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSendInvite} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-black">Invite {inviteTarget.full_name}</h3>
              <button type="button" onClick={() => setInviteTarget(null)} className="text-slate-400 hover:text-black">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Squad</label>
              <select
                value={inviteSquadId}
                onChange={(e) => setInviteSquadId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {mySquads.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role Title</label>
              <input
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={2}
                value={inviteMessage}
                onChange={(e) => setInviteMessage(e.target.value)}
                placeholder="Join our squad!"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInviteTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingInvite}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submittingInvite ? "Sending..." : "Send Invite"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
