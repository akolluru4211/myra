"use client";

export const dynamic = "force-dynamic";

import Image from "next/image";
import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import QrConnectScanner from "@/components/network/QrConnectScanner";
import { PublicUserProfile } from "@/lib/types";
import UserProfileDetailModal from "@/components/networking/UserProfileDetailModal";
import DirectMessageModal from "@/components/networking/DirectMessageModal";
import {
  Users,
  Search,
  UserPlus,
  Check,
  Clock,
  Filter,
  CheckCircle2,
  Globe
} from "lucide-react";

export default function NetworkPage() {
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const qrConnectTarget = searchParams?.get("connect");
  const [showQrScanner, setShowQrScanner] = useState(false);

  const [activeTab, setActiveTab] = useState<"all" | "students" | "professionals" | "connections" | "pending">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSkillFilter, setSelectedSkillFilter] = useState<string>("All");
  const [loading, setLoading] = useState(true);
  const [memberError, setMemberError] = useState(false);

  const [students, setStudents] = useState<PublicUserProfile[]>([]);
  const [professionals, setProfessionals] = useState<PublicUserProfile[]>([]);
  const [activeConnections, setActiveConnections] = useState<any[]>([]);
  const [pendingReceived, setPendingReceived] = useState<any[]>([]);
  const [pendingSent, setPendingSent] = useState<any[]>([]);

  // Modals state
  const [selectedUserDetail, setSelectedUserDetail] = useState<PublicUserProfile | null>(null);
  const [selectedDmPeer, setSelectedDmPeer] = useState<PublicUserProfile | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [notificationToast, setNotificationToast] = useState<{ message: string; type: "success" | "info" } | null>(null);

  // Fetch real network members from database
  const loadNetworkData = useCallback(async (query = "") => {
    setLoading(true);
    setMemberError(false);
    try {
      const url = `/api/network/members?query=${encodeURIComponent(query)}`;
      const headers: Record<string, string> = {};
      if (user?.uid) {
        headers["x-user-id"] = user.uid;
      }
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error("Member directory unavailable");
      const data = await res.json();

      if (!data.success) throw new Error("Member directory unavailable");
      setStudents(data.students || []);
      setProfessionals(data.professionals || []);
    } catch (err) {
      setMemberError(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Fetch real connections
  const loadConnections = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/network/connections", {
        headers: { "x-user-id": user.uid },
      });
      const data = await res.json();
      if (data.success) {
        setActiveConnections(data.connections || []);
        setPendingReceived(data.pendingReceived || []);
        setPendingSent(data.pendingSent || []);
      }
    } catch (err) {
      console.warn("Failed to load connections:", err);
    }
  }, [user]);

  useEffect(() => {
    if (user) void loadConnections();
  }, [user, loadConnections]);

  useEffect(() => {
    if (!user || !qrConnectTarget || qrConnectTarget === user.uid) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/network/connections", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            receiverId: qrConnectTarget,
            requestType: "peer",
            message: "Connected via EdWorld Profile QR",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          if (res.ok && data.success) {
            showToast("Connection request sent via QR!");
            void loadConnections();
          } else if (data.error) {
            showToast(data.error, "info");
          }
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [user, qrConnectTarget, loadConnections]);

  useEffect(() => {
    if (!user) return;
    const handler = setTimeout(() => void loadNetworkData(searchQuery), 250);
    return () => clearTimeout(handler);
  }, [user, searchQuery, loadNetworkData]);

  // Trigger Toast Notification
  const showToast = (message: string, type: "success" | "info" = "success") => {
    setNotificationToast({ message, type });
    setTimeout(() => {
      setNotificationToast(null);
    }, 4000);
  };

  // Handle Connect Request
  const handleConnect = async (targetUserId: string) => {
    if (!user) {
      showToast("Please sign in or create an account to connect with peers.", "info");
      return;
    }
    if (actionInProgress) return;
    setActionInProgress(targetUserId);

    try {
      const res = await fetch("/api/network/connections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.uid,
        },
        body: JSON.stringify({
          receiverId: targetUserId,
          message: "Let's connect on Edworld Co. verified network!",
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast("Connection request sent.");
        await loadConnections();
        await loadNetworkData(searchQuery);
      } else {
        showToast(data.error || "Unable to send request.", "info");
      }
    } catch (err) {
      console.error("Connection error:", err);
    } finally {
      setActionInProgress(null);
    }
  };

  // Handle Accept Connection
  const handleAcceptConnection = async (connectionId: string, partnerName: string) => {
    if (!user || actionInProgress) return;
    setActionInProgress(connectionId);

    try {
      const res = await fetch("/api/network/connections", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.uid,
        },
        body: JSON.stringify({
          connectionId,
          action: "accept",
        }),
      });

      const data = await res.json();
      if (data.success) {
        showToast(`Connected with ${partnerName}.`);
        await loadConnections();
        await loadNetworkData(searchQuery);
      }
    } catch (err) {
      console.error("Accept connection error:", err);
    } finally {
      setActionInProgress(null);
    }
  };

  // Combine and filter list
  const allMembers = [...students, ...professionals];

  // Collect unique skills for filtering
  const allSkills = Array.from(
    new Set(allMembers.flatMap((m) => m.skills || []).filter(Boolean))
  ).slice(0, 10);

  const filterBySkill = (members: PublicUserProfile[]) => {
    if (selectedSkillFilter === "All") return members;
    return members.filter((m) => m.skills?.includes(selectedSkillFilter));
  };

  const getDisplayedMembers = () => {
    switch (activeTab) {
      case "students":
        return filterBySkill(students);
      case "professionals":
        return filterBySkill(professionals);
      case "connections": {
        const connIds = new Set(activeConnections.map((c) => c.partnerId));
        return filterBySkill(allMembers.filter((m) => connIds.has(m.userId)));
      }
      case "pending": {
        const pendingIds = new Set(pendingReceived.map((p) => p.partnerId));
        return filterBySkill(allMembers.filter((m) => pendingIds.has(m.userId)));
      }
      case "all":
      default:
        return filterBySkill(allMembers);
    }
  };

  const displayedList = getDisplayedMembers();

  return (
    <div className="w-full text-slate-900 font-sans space-y-6 animate-in fade-in duration-200">
      {/* Real-Time Toast Notification */}
      {notificationToast && (
        <div className="fixed top-20 right-6 z-50 bg-[#151515] text-[#fae3a3] px-4 py-3 rounded-xl shadow-[0_0_24px_rgba(231,191,97,0.2)] border border-[#e7bf61]/40 flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <p className="text-xs font-semibold">{notificationToast.message}</p>
        </div>
      )}

      {/* QR Connect Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#39352c] bg-[#151515] px-4 py-3">
        <div className="text-xs text-[#c2a878]">
          <strong className="text-[#fae3a3]">In-Person Networking:</strong> Scan another student&apos;s Profile QR code to connect instantly.
        </div>
        <button
          type="button"
          onClick={() => setShowQrScanner((v) => !v)}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#fae3a3] via-[#e7bf61] to-[#d5a749] text-[#17120a] text-xs font-extrabold cursor-pointer shadow-[0_0_16px_rgba(231,191,97,0.3)]"
        >
          {showQrScanner ? "Hide QR Scanner" : "Scan QR to Connect"}
        </button>
      </div>

      {showQrScanner && (
        <div className="max-w-lg">
          <QrConnectScanner
            onConnected={() => {
              showToast("Connection request sent via QR!");
              void loadConnections();
            }}
          />
        </div>
      )}

      {/* Header Station */}
      <div className=" border-b border-blue-100 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6  text-black">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-[1.75rem] sm:text-4xl lg:text-[2.5rem] font-semibold leading-tight tracking-tight text-slate-950">
              Member directory
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
              Connect with university students, researchers, and engineering peers.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-3 self-stretch rounded-xl border border-blue-100 bg-white py-2 sm:self-auto">
            <div className="px-2 py-1 text-center sm:px-4 border-r border-blue-100">
              <div className="text-base sm:text-lg font-bold text-black tabular-nums font-mono">
                {allMembers.length}
              </div>
              <div className="text-[11px] font-medium text-slate-600">Members</div>
            </div>
            <div className="px-2 py-1 text-center sm:px-4 border-r border-blue-100">
              <div className="text-base sm:text-lg font-bold text-black tabular-nums font-mono">
                {activeConnections.length}
              </div>
              <div className="text-[11px] font-medium text-slate-600">Connected</div>
            </div>
            <div className="px-2 py-1 text-center sm:px-4">
              <div className="text-base sm:text-lg font-bold text-black tabular-nums font-mono">
                {pendingReceived.length}
              </div>
              <div className="text-[11px] font-medium text-slate-600">Pending</div>
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className=" border-b border-blue-100 pb-4 space-y-4  text-black">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search members by name or skill" placeholder="Search by name or skill"
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-blue-50 border border-blue-200 rounded-xl text-black placeholder:text-slate-500 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-200"
              />
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto pb-1 sm:pb-0">
              {[
                { id: "all", label: "All Members", count: allMembers.length },
                { id: "students", label: "Students", count: students.length },
                { id: "professionals", label: "Professionals", count: professionals.length },
                { id: "connections", label: "Connections", count: activeConnections.length },
                { id: "pending", label: "Requests", count: pendingReceived.length },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer border ${
                      isActive
                        ? "bg-[#e7bf61] text-[#17120a] font-bold border-[#e7bf61] shadow-[0_0_12px_rgba(231,191,97,0.3)]"
                        : "bg-[#151515] text-[#c2a878] hover:text-[#fae3a3] border-[#39352c]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                        isActive ? "bg-[#17120a]/15 text-[#17120a]" : "bg-[#202020] text-[#c2a878]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Skill Filter Chips */}
          {allSkills.length > 0 && (
            <div className="flex items-center gap-1.5 pt-3 border-t border-blue-100 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-semibold text-slate-600 pr-1 flex items-center gap-1">
                <Filter className="w-3 h-3 text-slate-600" />
                Skills:
              </span>
              <button
                onClick={() => setSelectedSkillFilter("All")}
                className={`px-3 py-1 text-[11px] font-medium rounded-lg transition-colors cursor-pointer border ${
                  selectedSkillFilter === "All"
                    ? "bg-white text-slate-950 font-bold border-white"
                    : "bg-blue-50 text-slate-600 hover:text-black border-blue-100"
                }`}
              >
                All
              </button>
              {allSkills.map((sk, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedSkillFilter(sk)}
                  className={`px-3 py-1 text-[11px] font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer border ${
                    selectedSkillFilter === sk
                      ? "bg-white text-slate-950 font-bold border-white"
                      : "bg-blue-50 text-slate-600 hover:text-black border-blue-100"
                  }`}
                >
                  {sk}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Member Cards Grid */}
        {!authLoading && !user ? (
          <div className="py-10 text-center">
            <p className="mb-3 text-slate-700">Sign in to browse the member directory.</p>
            <Link href="/login?redirectUrl=%2Fnetwork" className="font-semibold text-blue-700 underline">Sign in</Link>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className=" rounded-3xl p-6 border border-blue-100 animate-pulse space-y-4 ">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-blue-100"></div>
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-blue-100 rounded w-3/4"></div>
                    <div className="h-3 bg-blue-100 rounded w-1/2"></div>
                  </div>
                </div>
                <div className="h-8 bg-blue-50 rounded-xl"></div>
              </div>
            ))}
          </div>
        ) : memberError ? (
          <div className="py-10 text-center">
            <p role="alert" className="mb-3 text-slate-700">The member directory couldn’t load.</p>
            <button type="button" onClick={() => void loadNetworkData(searchQuery)} className="font-semibold text-blue-700 underline">Retry</button>
          </div>
        ) : displayedList.length === 0 ? (
          <div className="py-10 text-center max-w-md mx-auto space-y-4  text-black">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-slate-600 flex items-center justify-center mx-auto ">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-black font-display">
                {searchQuery ? "No members found" : "No public profiles"}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-normal">
                {searchQuery
                  ? `No members matched "${searchQuery}". Try clearing your search.`
                  : "No members have shared a public profile yet — be the first."}
              </p>
            </div>
            <div>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white hover:bg-slate-200 text-slate-950 transition-all  cursor-pointer"
              >
                Update Profile Settings
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedList.map((member) => {
              const initials = (member.name || "U")
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

              const isOwnProfile = member.userId === user?.uid;
              const isConnected = member.connectionStatus === "accepted";
              const isPendingSent = member.connectionStatus === "pending_sent";
              const isPendingReceived = member.connectionStatus === "pending_received";

              return (
                <article key={member.userId} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#39352c] bg-[#151515] text-[#f3d58e]">
                  <div aria-hidden="true" className="h-20 bg-gradient-to-r from-[#1a150b] via-[#2b2416] to-[#151515] border-b border-[#39352c]" />
                  <div className="flex flex-1 flex-col px-5 pb-5">
                    <div className="-mt-12 mb-4 grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-[#151515] bg-[#2b2416] text-2xl font-semibold text-[#fae3a3] relative">
                      <span aria-hidden="true">{initials}</span>
                      {member.avatarUrl && (
                        <Image unoptimized src={member.avatarUrl}
                          alt=""
                          width={96}
                          height={96}
                          loading="lazy"
                          decoding="async"
                          onError={(event) => { event.currentTarget.hidden = true; }}
                          className="absolute inset-0 size-full object-cover"
                        />
                      )}
                    </div>
                    <h3 className="break-words text-lg font-semibold leading-tight">{member.name}</h3>
                    {member.headline && <p className="mt-1 break-words text-sm text-slate-700">{member.headline}</p>}
                    {member.bio?.trim() && <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-slate-600">{member.bio.trim()}</p>}

                    <div className="mt-auto flex flex-wrap gap-2 pt-5">
                      <button
                        type="button"
                        onClick={() => setSelectedUserDetail(member)}
                        aria-label={`View ${member.name}'s profile`}
                        className="min-h-11 flex-1 rounded-full border border-blue-200 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
                      >
                        Profile
                      </button>
                      {isOwnProfile ? (
                        <Link href="/profile" className="grid min-h-11 flex-1 place-items-center rounded-full bg-blue-50 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-100">
                          Edit profile
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={isConnected || isPendingSent || actionInProgress === (isPendingReceived ? member.connectionId : member.userId)}
                          onClick={() => isPendingReceived && member.connectionId
                            ? void handleAcceptConnection(member.connectionId, member.name)
                            : void handleConnect(member.userId)}
                          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:bg-blue-50 disabled:text-slate-700"
                        >
                          {isConnected ? <Check aria-hidden="true" size={16} /> : isPendingSent ? <Clock aria-hidden="true" size={16} /> : <UserPlus aria-hidden="true" size={16} />}
                          {isConnected ? "Connected" : isPendingSent ? "Pending" : isPendingReceived ? "Accept" : "Connect"}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

      {/* Profile Detail Modal */}
      <UserProfileDetailModal
        key={selectedUserDetail?.userId}
        user={selectedUserDetail}
        isOpen={Boolean(selectedUserDetail)}
        onClose={() => setSelectedUserDetail(null)}
        onConnect={selectedUserDetail?.userId === user?.uid ? undefined : handleConnect}
        onOpenMessage={selectedUserDetail?.userId === user?.uid ? undefined : setSelectedDmPeer}
        isConnecting={Boolean(actionInProgress)}
      />

      {/* Direct Messaging Modal */}
      <DirectMessageModal
        key={`${user?.uid ?? ""}:${selectedDmPeer?.userId ?? ""}`}
        peer={selectedDmPeer}
        isOpen={Boolean(selectedDmPeer)}
        onClose={() => setSelectedDmPeer(null)}
        onMessageSent={() => showToast("Message sent.")}
      />
    </div>
  );
}
