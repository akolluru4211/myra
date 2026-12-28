"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { 
  ShieldCheck, 
  ExternalLink, 
  Briefcase, 
  Award, 
  FolderGit2, 
  Share2, 
  Check, 
  Layers, 
  Copy,
  Globe,
  MapPin,
  GraduationCap,
  Building2,
  Lock,
  ArrowRight,
  UserX,
  UserPlus,
  MessageSquare
} from "lucide-react";

export default function PublicProfileViewPage() {
  const params = useParams();
  const router = useRouter();
  const { user, profile: authProfile } = useAuth();
  const usernameParam = ((params?.username as string) || "").trim();

  const [profile, setProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [isUpdatingPublic, setIsUpdatingPublic] = useState(false);

  useEffect(() => {
    if (!usernameParam) return;

    const controller = new AbortController();
    const fetchProfile = async () => {
      setProfile(null);
      setLoading(true);
      setErrorStatus(null);
      setErrorMessage("");

      try {
        const res = await fetch(`/api/profile/public/${encodeURIComponent(usernameParam)}`, { signal: controller.signal, cache: "no-store" });
        const json = await res.json();

        if (controller.signal.aborted) return;
        if (res.ok && json.success && json.data) {
          setProfile(json.data);
        } else {
          setErrorStatus(res.status);
          setErrorMessage(json.error?.message || "Profile unavailable.");
        }
      } catch (err: any) {
        if (controller.signal.aborted) return;
        setErrorStatus(500);
        setErrorMessage("Failed to load profile. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchProfile();
    return () => controller.abort();
  }, [usernameParam, user, authProfile]);

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleMakePublic = async () => {
    if (isUpdatingPublic) return;
    setIsUpdatingPublic(true);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isPublic: true,
          username: profile.username
        })
      });
      if (res.ok) {
        setProfile((prev: any) => ({ ...prev, isPublic: true }));
        setErrorStatus(null);
      }
    } catch (e) {
      console.error("Failed to update visibility:", e);
    } finally {
      setIsUpdatingPublic(false);
    }
  };

  // 1. Loading State
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-stone-800">
        <div className="w-10 h-10 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Loading verified profile...</p>
      </div>
    );
  }

  // 2. Private / Not Found State
  if (errorStatus || !profile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full border-stone-200/80 p-8 text-center space-y-6 border-b">
          <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
            {errorStatus === 403 ? <Lock className="w-7 h-7 text-amber-600" /> : <UserX className="w-7 h-7" />}
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold font-serif text-stone-900">
              {errorStatus === 403 ? "Private Profile" : "User Profile Not Found"}
            </h1>
            <p className="text-xs text-stone-500 leading-relaxed">
              {errorMessage || `The profile for "${usernameParam}" does not exist or has not been made publicly visible.`}
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
            {user && (
              <button
                type="button"
                onClick={handleMakePublic}
                disabled={isUpdatingPublic || profile.ageBand !== "18+"}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isUpdatingPublic ? "Publishing..." : "Make Profile Public"}
              </button>
            )}
            <Link
              href="/dashboard"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-all shadow-xs"
            >
              Go to Dashboard
            </Link>
            <Link
              href="/"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold transition-all"
            >
              Return to Homepage
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isMinor = profile.ageBand && profile.ageBand !== "18+";
  if (isMinor) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full border-stone-200 p-8 text-center space-y-4 border-b">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-serif font-bold text-stone-900">Private Student Profile</h2>
          <p className="text-xs text-stone-500">
            Learner accounts under 18 are kept strictly confidential per child protection guidelines.
          </p>
          <Link href="/dashboard" className="inline-block mt-2 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const displayName = profile.name || "Software Engineer";
  const userInitial = displayName.charAt(0).toUpperCase();
  const projects = profile.projects || [];
  const certs = profile.certifications || [];

  return (
    <div className="min-h-screen bg-background text-stone-900 p-4 sm:p-8 font-sans selection:bg-emerald-100 selection:text-emerald-900">
      <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
        
        {/* Owner Preview Banner */}
        {profile.isOwner && !profile.isPublic && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 text-xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Owner Preview:</strong> Your profile is currently <strong>Private</strong>. Only you can view this page.
              </span>
            </div>
            <button
              onClick={handleMakePublic}
              disabled={isUpdatingPublic}
              className="px-3.5 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isUpdatingPublic ? "Making Public..." : "Make Public"}
            </button>
          </div>
        )}

        {/* Profile Card */}
        <div className="p-6 sm:p-8 border-stone-200/80 space-y-6 border-b">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            
            <div className="flex items-start gap-4 sm:gap-5">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-neutral-900 text-white font-serif font-bold text-2xl sm:text-3xl flex items-center justify-center shadow-xs shrink-0">
                {userInitial}
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 leading-tight">
                    {displayName}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-neutral-100 text-black text-[10px] font-bold border border-neutral-200 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-black" /> Member
                  </span>
                </div>

                <p className="text-xs sm:text-sm font-medium text-stone-600">
                  {profile.headline}
                </p>

                <div className="flex items-center gap-3 text-xs text-stone-500 font-medium pt-1 flex-wrap">
                  <span className="font-mono text-emerald-800">@{profile.username}</span>
                  {profile.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-stone-400" />
                      {profile.location}
                    </span>
                  )}
                  {profile.college && (
                    <span className="flex items-center gap-1">
                      <GraduationCap className="w-3 h-3 text-stone-400" />
                      {profile.college}
                    </span>
                  )}
                  {profile.company && (
                    <span className="flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-stone-400" />
                      {profile.company}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start shrink-0">
              <Link href={`/u/${profile.username}/portfolio`} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs">
                <FolderGit2 className="w-3.5 h-3.5" />
                <span>View Portfolio</span>
              </Link>
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-stone-500" />}
                <span>{copied ? "Link Copied!" : "Share Profile"}</span>
              </button>

              {profile.isOwner ? (
                <Link
                  href="/profile"
                  className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition-colors"
                >
                  Edit Profile
                </Link>
              ) : user ? (
                <Link
                  href="/network"
                  className="px-4 py-2 rounded-xl bg-background hover:bg-black text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
                >
                  <UserPlus className="w-3.5 h-3.5 text-brand" />
                  <span>Network Directory</span>
                </Link>
              ) : null}
            </div>
          </div>

          {profile.bio && (
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed border-t border-stone-100 pt-4">
              {profile.bio}
            </p>
          )}

          {/* Social Links */}
          {(profile.githubUrl || profile.linkedinUrl || profile.leetcodeUrl || profile.portfolioUrl) && (
            <div className="flex items-center gap-2 pt-2 flex-wrap border-t border-stone-100">
              {profile.githubUrl && (
                <a
                  href={profile.githubUrl.startsWith("http") ? profile.githubUrl : `https://${profile.githubUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>GitHub</span>
                  <ExternalLink className="w-3 h-3 text-stone-400" />
                </a>
              )}
              {profile.linkedinUrl && (
                <a
                  href={profile.linkedinUrl.startsWith("http") ? profile.linkedinUrl : `https://${profile.linkedinUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>LinkedIn</span>
                  <ExternalLink className="w-3 h-3 text-stone-400" />
                </a>
              )}
              {profile.leetcodeUrl && (
                <a
                  href={profile.leetcodeUrl.startsWith("http") ? profile.leetcodeUrl : `https://${profile.leetcodeUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>LeetCode</span>
                  <ExternalLink className="w-3 h-3 text-stone-400" />
                </a>
              )}
              {profile.portfolioUrl && (
                <a
                  href={profile.portfolioUrl.startsWith("http") ? profile.portfolioUrl : `https://${profile.portfolioUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>Portfolio Site</span>
                  <Globe className="w-3 h-3 text-stone-400" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Skills */}
        {profile.skills && profile.skills.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-sm font-serif font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700" />
              <span>Skills &amp; Technologies</span>
            </h2>
            <div className="p-5 border-stone-200/80 flex flex-wrap gap-2 border-b">
              {profile.skills.map((skill: any, idx: number) => {
                const name = typeof skill === "string" ? skill : skill.name || skill.id;
                return (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-xl bg-stone-50 text-stone-700 text-xs font-semibold border border-stone-200/80"
                  >
                    {name}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Projects */}
        <div className="space-y-4">
          <h2 className="text-sm font-serif font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-emerald-700" />
            <span>Featured Projects ({projects.length})</span>
          </h2>

          {projects.length === 0 ? (
            <div className="p-8 border-stone-200/80 text-center text-xs text-stone-500 border-b">
              No public projects published yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {projects.map((proj: any) => (
                <div
                  key={proj.id}
                  className="p-5 rounded-3xl bg-white border border-stone-200/80 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <h3 className="font-serif font-bold text-sm text-stone-900">{proj.title}</h3>
                    {proj.description && (
                      <p className="text-xs text-stone-600 line-clamp-3 leading-relaxed">
                        {proj.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-3 pt-2 border-t border-stone-100">
                    <div className="flex items-center gap-2">
                      {proj.liveUrl && (
                        <a
                          href={proj.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-stone-900 text-white font-bold text-xs flex items-center gap-1 hover:bg-stone-800 transition-colors shadow-xs"
                        >
                          <span>Live Demo</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {proj.githubUrl && (
                        <a
                          href={proj.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold text-xs flex items-center gap-1 transition-colors"
                        >
                          <span>Code Repository</span>
                          <ExternalLink className="w-3 h-3 text-stone-500" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
