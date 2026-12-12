"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { JobListing, JobType, JobSourceType, ResumeContent } from "@/lib/types";
import { getOpenUnstopRoles } from "@/lib/data/opportunities";
import { supabase } from "@/lib/supabase";
import { calculateJobMatch, JobMatchAnalysis } from "@/lib/services/job-match-scorer";
import { 
  Briefcase, 
  Search, 
  MapPin, 
  Sparkles, 
  ArrowRight, 
  Building2, 
  FileCheck,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Filter,
  AlertTriangle,
  SlidersHorizontal,
  ChevronDown
} from "lucide-react";
import Input from "@/components/ui/Input";
import AuthGuard from "@/components/auth/AuthGuard";

const listingsPerPage = 24;

export default function JobBoardPage({ internshipsOnly = false }: { internshipsOnly?: boolean }) {
  const { user, profile, isEmployer } = useAuth();
  const [approvedJobs, setApprovedJobs] = useState<JobListing[]>([]);
  const [liveJobs, setLiveJobs] = useState<JobListing[]>([]);
  const studentId = user?.uid;
  const jobs = useMemo(() => {
    const curated: JobListing[] = getOpenUnstopRoles().map((role) => ({
      id: role.id,
      title: role.title,
      company: role.organization,
      description: role.summary || "See the listing for application requirements.",
      location: role.location,
      type: role.employmentType === "internship" ? "internship" : "full-time",
      skillsRequired: [],
      postedBy: role.organization,
      applicationDeadline: role.deadline,
      createdAt: "",
      isActive: true,
      moderationStatus: "approved",
      sourceType: "aggregated_api",
      sourceName: role.source,
      externalUrl: role.url,
    }));
    const seen = new Set<string>();
    return [...approvedJobs, ...curated, ...liveJobs].filter((job) => {
      const key = job.externalUrl || job.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [approvedJobs, liveJobs]);
  const [activeResume, setActiveResume] = useState<ResumeContent | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSource, setSelectedSource] = useState<string>("all");
  const [minMatchThreshold, setMinMatchThreshold] = useState<number>(0);
  const [sortByMatch, setSortByMatch] = useState(true);
  const [approvedLoading, setApprovedLoading] = useState(true);
  const [liveLoading, setLiveLoading] = useState(true);
  const isLoading = approvedLoading || liveLoading;
  const [feedNotice, setFeedNotice] = useState("");
  const [databaseUnavailable, setDatabaseUnavailable] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  // 1. Load active resume content for match calibration
  useEffect(() => {
    try {
      const savedResumes = localStorage.getItem("edworld_resumes");
      if (savedResumes) {
        const parsed = JSON.parse(savedResumes);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setActiveResume(parsed[0].content || null);
        }
      }
    } catch (e) {
      console.warn("Failed to load resume for job match:", e);
    }
  }, [user]);

  // Load live employer openings alongside approved EdWorld listings.
  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    const loadJobs = async () => {
      setApprovedLoading(true);
      setLiveLoading(true);
      setFeedNotice("");
      setDatabaseUnavailable(false);
      void fetch("/api/jobs/employer-feeds", { signal: AbortSignal.timeout(12000) })
        .then(async (response): Promise<JobListing[]> => {
          if (!response.ok) throw new Error("Employer feeds unavailable");
          const { jobs, unavailableEmployers } = await response.json();
          if (!cancelled && Array.isArray(unavailableEmployers) && unavailableEmployers.length > 0) {
            setFeedNotice(`Couldn’t load openings from ${unavailableEmployers.join(", ")}. Other listings are shown below.`);
          }
          return Array.isArray(jobs) ? jobs : [];
        })
        .catch(() => {
          if (!cancelled) setFeedNotice("Live employer openings are temporarily unavailable.");
          return [];
        })
        .then((openings) => {
          if (!cancelled) setLiveJobs(openings);
        })
        .finally(() => {
          if (!cancelled) setLiveLoading(false);
        });
      try {
        const { data, error } = await supabase
          .from("jobs")
          .select("*")
          .eq("is_active", true)
          .eq("moderation_status", "approved")
          .abortSignal(AbortSignal.timeout(10000));
        if (error) throw error;

        if (data && data.length > 0) {
          const mapped: JobListing[] = data.map((j) => ({
            id: j.id,
            title: j.title,
            company: j.company,
            description: j.description,
            location: j.location,
            type: j.type === "full_time" ? "full-time" : (j.type as JobType),
            skillsRequired: j.skills_required || [],
            postedBy: j.posted_by || "admin",
            applicationDeadline: j.application_deadline,
            createdAt: j.created_at,
            isActive: j.is_active,
            moderationStatus: j.moderation_status,
            salaryRange: j.salary_range,
            category: j.category,
            externalUrl: j.external_url,
            sourceNotes: j.source_notes,
            experienceLevel: j.experience_level,
            sourceType: (j.source_type || "admin_curated") as JobSourceType,
            sourceName: j.source_name || "Curated by Edworld",
            postedAt: j.posted_at || j.created_at,
            lastVerifiedAt: j.last_verified_at || j.created_at,
            isStale: j.is_stale ?? false,
            expiresAt: j.expires_at,
          }));
          if (!cancelled) setApprovedJobs(mapped);
        } else if (!cancelled) {
          setApprovedJobs([]);
        }
      } catch (err) {
        console.warn("Failed to load jobs from Supabase:", err);
        if (!cancelled) setDatabaseUnavailable(true);
      } finally {
        if (!cancelled) setApprovedLoading(false);
      }
    };

    loadJobs();
    return () => { cancelled = true; };
  }, [loadAttempt, studentId]);

  const isAdult = user ? user.ageBand === "18+" : true;

  // 3. Compute authoritative match scores using shared JobMatchScorer
  const scoredJobs = useMemo(() => {
    return jobs.map((job) => {
      const match = calculateJobMatch(
        {
          id: job.id,
          title: job.title,
          description: job.description,
          skillsRequired: job.skillsRequired,
          experienceLevel: job.experienceLevel,
          category: job.category,
        },
        activeResume,
        profile
      );

      return {
        ...job,
        matchScore: match.score,
        matchAnalysis: match,
      };
    });
  }, [jobs, activeResume, profile]);

  // 4. Filter and sort
  const filteredJobs = useMemo(() => {
    return scoredJobs
      .filter((job) => {
        if ((job.type === "internship") !== internshipsOnly) return false;
        const isVisible = !job.isStale &&
          (!job.expiresAt || new Date(job.expiresAt).getTime() > Date.now()) &&
          (!job.applicationDeadline || new Date(job.applicationDeadline).getTime() > Date.now()) &&
          (isAdult || job.type === "internship");
        const matchesSearch =
          job.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          job.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (job.category && job.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
          job.skillsRequired.some((s) => s.toLowerCase().includes(searchTerm.toLowerCase()));
        
        const matchesType = selectedType === "all" || job.type === selectedType;
        const matchesCategory = selectedCategory === "all" || (job.category && job.category.toLowerCase() === selectedCategory.toLowerCase());
        const matchesSource = selectedSource === "all" || job.sourceType === selectedSource;
        const matchesThreshold = (job.matchScore || 0) >= minMatchThreshold;
        
        return isVisible && matchesSearch && matchesType && matchesCategory && matchesSource && matchesThreshold;
      })
      .sort((a, b) => {
        if (sortByMatch) return (b.matchScore || 0) - (a.matchScore || 0);
        const dateA = new Date(a.postedAt || a.createdAt).getTime();
        const dateB = new Date(b.postedAt || b.createdAt).getTime();
        return dateB - dateA;
      });
  }, [scoredJobs, searchTerm, selectedType, selectedCategory, selectedSource, minMatchThreshold, sortByMatch, isAdult, internshipsOnly]);

  const pageCount = Math.max(1, Math.ceil(filteredJobs.length / listingsPerPage));
  const currentPage = Math.min(page, pageCount);
  const firstListing = (currentPage - 1) * listingsPerPage;
  const visibleJobs = filteredJobs.slice(firstListing, firstListing + listingsPerPage);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, selectedType, selectedCategory, selectedSource, minMatchThreshold, sortByMatch, internshipsOnly]);

  // Helper for source badge UI
  const renderSourceBadge = (job: JobListing) => {
    if (job.isStale) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-300 border border-rose-500/20">
          <AlertTriangle className="w-3 h-3 text-rose-400" />
          <span>Verification pending</span>
        </span>
      );
    }

    switch (job.sourceType) {
      case "employer_posted":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFF6FF]0/10 text-emerald-300 border border-emerald-500/20">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>Verified employer</span>
          </span>
        );
      case "aggregated_api":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
            <Building2 className="w-3 h-3 text-cyan-400" />
            <span>{job.sourceName || "Partner feed"}</span>
          </span>
        );
      case "admin_curated":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFF6FF]0/10 text-amber-300 border border-amber-500/20">
            <CheckCircle2 className="w-3 h-3 text-amber-400" />
            <span>Curated role</span>
          </span>
        );
    }
  };

  // Adult gate
  if (!isAdult && user) {
    return (
      <AuthGuard>
        <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-6 bg-transparent font-sans text-slate-900">
          <div className="max-w-md w-full border-blue-100/80 p-8 text-center space-y-6 border-b">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] border border-blue-200 text-[#2563EB] flex items-center justify-center mx-auto shadow-xs">
              <Briefcase className="w-7 h-7 text-[#2563EB]" />
            </div>
            <div className="space-y-2">
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium border border-blue-200/80">
                {user.ageBand === "13-15" ? "Junior Track" : "Explorer Track"}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-display">
                This job board is for adults 18+
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed font-normal">
                You can still use EdWorld’s learning and practice tools.
              </p>
            </div>
            <Link
              href="/dashboard"
              className="w-full py-3 px-4 rounded-xl font-bold text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center gap-2 transition-all shadow-md shadow-indigo-500/20 cursor-pointer"
            >
              <span>Return to dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <div className="w-full min-w-0 text-slate-900 font-sans space-y-6 sm:space-y-8 animate-in fade-in duration-300">
        {/* Header Bar */}
        <div className="border-b border-blue-100 pb-5 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
            <div className="min-w-0 space-y-2">
              <h1 className="text-[1.75rem] sm:text-4xl lg:text-[2.5rem] font-semibold leading-tight tracking-tight text-slate-950">
                {internshipsOnly ? "Internships" : "Jobs"}
              </h1>
            </div>

            <div className="flex items-center flex-wrap gap-2.5 sm:gap-3">
              <Link
                href="/profile/applied"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-100"
              >
                <FileCheck className="w-4 h-4 text-[#2563EB]" />
                <span>My Applications</span>
              </Link>

              {isEmployer && (
                <Link
                  href="/employer/dashboard"
                  className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-white" />
                  <span>Employer Studio</span>
                </Link>
              )}
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="space-y-4 border-b border-blue-100 pb-4">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              {/* Search Input */}
              <div className="min-w-0 flex-1">
                <Input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search by title, company, category, or skill"
                  placeholder="Search roles, companies, or skills"
                  icon={<Search className="w-4 h-4 text-slate-400" />}
                  className="py-2.5 text-xs sm:text-sm bg-slate-50 border-blue-200/80 text-slate-900 placeholder-slate-400 rounded-xl focus:ring-[#5C59E8]/20 focus:border-[#2563EB]"
                />
              </div>

              {/* Sort Toggle & Filter Toggle Button */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSortByMatch(!sortByMatch)}
                  className={`min-h-11 px-3.5 py-2.5 rounded-xl text-sm font-semibold border transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    sortByMatch
                      ? "bg-[#2563EB] text-white border-transparent shadow-md shadow-indigo-500/20"
                      : "bg-slate-100 text-slate-600 border-blue-200/80 hover:text-slate-900 hover:border-slate-300"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                  <span>Sort: {sortByMatch ? "Best Match" : "Most Recent"}</span>
                </button>

                <button
                  type="button"
                  aria-expanded={filtersOpen}
                  aria-controls={filtersOpen ? "job-filters" : undefined}
                  onClick={() => setFiltersOpen(!filtersOpen)}
                  className="min-h-11 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 border border-blue-200/80 text-slate-700 flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  <span>Filters {filtersOpen ? "▲" : "▼"}</span>
                </button>
              </div>
            </div>

            {filtersOpen && (
              <div id="job-filters" className="grid grid-cols-1 gap-4 rounded-xl border border-blue-200 bg-slate-50 p-4 sm:grid-cols-2">
              {/* Source Filters */}
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 mr-1">Source:</span>
                {[
                  { id: "all", label: "All sources" },
                  { id: "admin_curated", label: "Curated" },
                  { id: "employer_posted", label: "Verified Employers" },
                  { id: "aggregated_api", label: "Partner Feeds" },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={selectedSource === s.id}
                    onClick={() => setSelectedSource(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                      selectedSource === s.id
                        ? "bg-[#2563EB] text-white font-bold border-[#2563EB]"
                        : "bg-slate-50 text-slate-600 border-blue-200/80 hover:text-slate-900 hover:border-slate-300"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Match Threshold Filter */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500">Minimum match:</span>
                {[0, 60, 75, 85].map((threshold) => (
                  <button
                    key={threshold}
                    type="button"
                    aria-pressed={minMatchThreshold === threshold}
                    onClick={() => setMinMatchThreshold(threshold)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                      minMatchThreshold === threshold
                        ? "bg-[#2563EB] text-white font-bold border-[#2563EB]"
                        : "bg-slate-50 text-slate-600 border-blue-200/80 hover:text-slate-900"
                    }`}
                  >
                    {threshold === 0 ? "All" : `${threshold}%+`}
                  </button>
                ))}
              </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Job / Work Type
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "all", label: "All Types" },
                      ...(internshipsOnly ? [] : [
                        { id: "full-time", label: "Full-Time" },
                        { id: "part-time", label: "Part-Time" },
                        { id: "contract", label: "Contract" },
                      ]),
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedType(t.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border ${
                          selectedType === t.id
                            ? "bg-[#2563EB] text-white font-bold border-[#2563EB]"
                            : "bg-white text-slate-600 border-blue-200/80 hover:text-slate-900"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                    Sector &amp; Industry
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "all", label: "All Sectors" },
                      { id: "MNC", label: "Enterprise & MNCs" },
                      { id: "Startup", label: "High-Growth Startups" },
                      { id: "Education", label: "EdTech & Research" },
                    ].map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCategory(c.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border ${
                          selectedCategory === c.id
                            ? "bg-[#2563EB] text-white font-bold border-[#2563EB]"
                            : "bg-white text-slate-600 border-blue-200/80 hover:text-slate-900"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Job Listings Grid */}
          {(feedNotice || databaseUnavailable) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 py-3 text-sm">
              <p role="status">{[feedNotice, databaseUnavailable && "EdWorld listings could not load."].filter(Boolean).join(" ")}</p>
              <button type="button" disabled={isLoading} onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="font-semibold text-blue-800 hover:underline disabled:opacity-50">Retry listings</button>
            </div>
          )}
          {isLoading && filteredJobs.length === 0 ? (
            <div role="status" aria-label="Loading listings" className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} aria-hidden="true" className="min-h-56 space-y-4 rounded-2xl border border-blue-100 bg-white p-4 motion-safe:animate-pulse sm:p-5">
                  <div className="flex items-start justify-between">
                    <div className="w-12 h-12 rounded-xl bg-slate-100" />
                    <div className="w-20 h-6 rounded-md bg-slate-100" />
                  </div>
                  <div className="h-5 bg-slate-100 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                  <div className="h-12 bg-slate-100 rounded w-full" />
                </div>
              ))}
            </div>
          ) : filteredJobs.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {visibleJobs.map((job) => {
                const score = job.matchScore || 70;
                const matchAnalysis = job.matchAnalysis;

                return (
                  <div
                    key={job.id}
                    className="min-w-0 p-4 sm:p-5 rounded-2xl bg-white border border-blue-100/80 hover:border-slate-300 shadow-[0_10px_30px_rgba(80,90,130,0.06)] transition-all flex flex-col justify-between space-y-4 group text-slate-900"
                  >
                    <div className="space-y-3.5">
                      {/* Top Row: Avatar + Title + Match Badge */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#2563EB] font-bold text-lg flex items-center justify-center shrink-0 font-display">
                            {job.company.charAt(0)}
                          </div>
                          <div>
                            <h3 className="font-semibold text-base text-slate-900 break-words group-hover:text-[#2563EB] transition-colors leading-snug font-display">
                              {job.title}
                            </h3>
                            <p className="text-xs text-slate-500 font-medium">{job.company}</p>
                          </div>
                        </div>

                        {/* Match Score Badge */}
                        <div className="text-right shrink-0">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            score >= 80
                              ? "bg-[#EFF6FF] text-[#1E40AF] border-blue-200"
                              : score >= 60
                              ? "bg-[#EFF6FF] text-[#1E40AF] border-blue-200"
                              : "bg-slate-50 text-slate-600 border-blue-200"
                          }`}>
                            <Sparkles className="w-3 h-3 text-[#2563EB]" />
                            <span className="tabular-nums font-mono">{score}%</span>
                            <span>match</span>
                          </span>
                        </div>
                      </div>

                      {/* Source Provenance Badge */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {renderSourceBadge(job)}
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium capitalize bg-slate-50 text-slate-600 border border-blue-200/80">
                          {job.type}
                        </span>
                        {job.category && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-50 text-slate-600 border border-blue-200/80">
                            {job.category}
                          </span>
                        )}
                      </div>

                      {job.description && job.description !== "See the employer’s listing for responsibilities and application requirements." && (
                        <p className="text-sm leading-relaxed text-slate-600 line-clamp-2">
                          {job.description}
                        </p>
                      )}

                      {/* Match Analysis Breakdown Pill */}
                      {matchAnalysis && matchAnalysis.matchedSkills.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-blue-200/80 text-xs space-y-1">
                          <div className="flex items-center justify-between text-slate-800 font-medium">
                            <span>Matched skills</span>
                            <span className="text-[#2563EB] font-bold text-xs tabular-nums font-mono">{matchAnalysis.matchedSkills.length} of {job.skillsRequired.length}</span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {matchAnalysis.matchedSkills.slice(0, 3).join(", ")}
                            {matchAnalysis.missingSkills.length > 0 && ` (Need: ${matchAnalysis.missingSkills[0]})`}
                          </p>
                        </div>
                      )}

                      {/* Skills Tags */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {job.skillsRequired.slice(0, 3).map((skill, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-blue-200/80 text-slate-700 text-xs"
                          >
                            {skill}
                          </span>
                        ))}
                        {job.skillsRequired.length > 3 && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-blue-200/80 text-slate-500 text-xs font-mono">
                            +{job.skillsRequired.length - 3}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Metadata & Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-blue-100 pt-3 text-sm">
                      <div className="flex flex-col text-slate-500 gap-0.5">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span className="line-clamp-2 max-w-[15rem] break-words font-medium text-slate-800">{job.location}</span>
                        </span>
                        {job.salaryRange && (
                          <span className="text-xs text-slate-500 truncate max-w-[140px] tabular-nums font-mono">
                            {job.salaryRange}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {job.externalUrl && (
                          <a
                            href={job.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Apply on Official Portal"
                            className="inline-flex min-h-11 items-center rounded-lg px-2 text-blue-800 hover:bg-blue-50"
                          >
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                              Apply on employer site <ExternalLink aria-hidden="true" className="w-4 h-4" />
                            </span>
                          </a>
                        )}
                        {!job.id.startsWith("greenhouse-") && !job.id.startsWith("unstop-") && <Link
                          href={`/jobs/${job.id}`}
                          className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-500/20 cursor-pointer"
                        >
                          <span>View Role</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-12 border-blue-100/80 text-center space-y-3 border-b">
              <Briefcase className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 font-display">
                {jobs.length === 0 && (feedNotice || databaseUnavailable) ? "Listings couldn’t load" : internshipsOnly ? "No matching internships" : "No matching jobs"}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto font-normal">
                Try another search or clear your filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedType("all");
                  setSelectedCategory("all");
                  setSelectedSource("all");
                  setMinMatchThreshold(0);
                }}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs mt-2 transition-all cursor-pointer shadow-md shadow-indigo-500/20 inline-flex items-center"
              >
                Clear filters
              </button>
            </div>
          )}
          {pageCount > 1 && (
            <nav aria-label="Listing pages" className="flex flex-wrap items-center justify-center gap-3 py-5 text-sm">
              <button type="button" className="min-h-11 px-3 disabled:opacity-40" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
              <span aria-live="polite">Page {currentPage} of {pageCount}</span>
              <button type="button" className="min-h-11 px-3 disabled:opacity-40" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
            </nav>
          )}
        </div>
      </AuthGuard>
    );
}
