"use client";

import EdThonSpotlight from "@/components/EdThonSpotlight";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { getCourseRoadmap, chapterPath, courseRoadmaps } from "@/lib/learn/course-roadmaps";
import { visualCourses } from "@/lib/learn/visual-courses";
import { 
  BookOpen, 
  Binary, 
  TrendingUp, 
  Database, 
  ArrowRight, 
  CheckCircle2, 
  Clock, 
  Award, 
  Search, 
  Filter, 
  GraduationCap, 
  ExternalLink,
  Flame,
  Zap,
  Code2,
  ChevronRight,
  ShieldCheck
} from "lucide-react";

interface EdLearnCatalogCourse {
  slug: string;
  title: string;
  tagline: string;
  track: "DSA" | "Aptitude" | "SQL";
  level: string;
  estimatedHours: number;
  prerequisites: string[];
  skills: string[];
  icon: string;
  color: string;
  totalModules: number;
  totalLessons: number;
  capstoneTitle: string;
  progress: {
    completedLessons: number;
    totalLessons: number;
    percentage: number;
    currentLessonId?: string;
    capstoneStatus: string;
    passed: boolean;
  };
}

export default function EdLearnHubPage() {
  const [progressAvailable, setProgressAvailable] = useState(false);
  const [courses, setCourses] = useState<EdLearnCatalogCourse[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let mounted = true;

    async function loadCatalog() {
      setLoading(true);
      setCatalogError(false);
      try {
        const response = await fetch("/api/edlearn/catalog", { signal: controller.signal });
        if (!response.ok) throw new Error("Catalog request failed");
        const data = await response.json();
        if (!data.success || !Array.isArray(data.courses)) throw new Error("Catalog response was invalid");
        if (mounted) {
          setCourses(data.courses);
          setProgressAvailable(data.progressAvailable === true);
        }
      } catch {
        if (mounted) setCatalogError(true);
      } finally {
        clearTimeout(timeout);
        if (mounted) setLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      mounted = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [catalogAttempt]);

  const query = searchQuery.trim().toLowerCase();
  const matches = query ? Object.keys(courseRoadmaps)
    .filter(slug => selectedTrack === "all" || selectedTrack === slug)
    .flatMap(slug => getCourseRoadmap(slug).flatMap(([title,topics]) =>
      topics.map((topic,i) => ({ slug, title, topic, step:i+1 }))
        .filter(item => item.topic.toLowerCase().includes(query) || title.toLowerCase().includes(query))
    )) : [];
  const labs = Object.entries(visualCourses).filter(([slug, lab]) => selectedTrack === "all" &&
    (!query || (slug+" "+lab.title+" "+lab.summary).toLowerCase().includes(query) || matches.some(m => m.slug === slug)));
  const filteredCourses = courses.filter((c) => {
    const matchesTrack = selectedTrack === "all" || c.track.toLowerCase() === selectedTrack.toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q || matches.some(m => m.slug === c.slug) ||
      c.title.toLowerCase().includes(q) ||
      c.tagline.toLowerCase().includes(q) ||
      c.skills.some((s) => s.toLowerCase().includes(q));
    return matchesTrack && matchesQuery;
  });

  // Identify returning student active course
  const activeCourse = courses.find((c) => c.progress.percentage > 0 && !c.progress.passed) || courses[0];

  const getTrackIcon = (iconName: string) => {
    switch (iconName) {
      case "Binary":
        return <Binary className="w-5 h-5" />;
      case "TrendingUp":
        return <TrendingUp className="w-5 h-5" />;
      case "Database":
        return <Database className="w-5 h-5" />;
      default:
        return <BookOpen className="w-5 h-5" />;
    }
  };

  return (
    <div className="min-h-screen font-sans text-slate-800 pb-16">
      {/* Main Container */}
      <div className="w-full space-y-6">
        <header className="space-y-3 border-b border-border pb-5">
          <h1 className="student-page-title">EdLearn</h1>
          {activeCourse && (
            <div className="flex flex-wrap items-baseline gap-x-4">
              <Link
                href={`/learn/${activeCourse.slug}`}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--brand)] underline-offset-4 hover:underline"
              >
                Continue {activeCourse.title}
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
              <span className="text-sm text-[var(--text-muted)]">
                {activeCourse.progress.completedLessons} of {activeCourse.progress.totalLessons} lessons complete
              </span>
            </div>
          )}
        </header>

        <nav aria-label="Practice options" className="flex flex-wrap gap-x-6 text-sm font-medium">
          <Link href="/daily" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Daily practice</Link>
          <Link href="/interviews" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Mock interviews</Link>
        </nav>

        {/* Filter & Search Bar */}
        <div className="pb-3 border-blue-100 flex flex-col sm:flex-row items-center justify-between gap-3 border-b">
          {/* Track Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            {[
              { id: "all", label: "All Tracks" },
              { id: "dsa", label: "DSA" },
              { id: "aptitude", label: "Aptitude" },
              { id: "sql", label: "SQL" }
            ].map((track) => (
              <button
                key={track.id}
                type="button"
                aria-pressed={selectedTrack === track.id} onClick={() => setSelectedTrack(track.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  selectedTrack === track.id
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-600 border border-blue-200/60"
                }`}
              >
                {track.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search concepts or skills..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-blue-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[#2563EB]"
            />
          </div>
        </div>

        {matches.length > 0 && <section aria-label="Matching concepts">
          <h2>Matching concepts ({matches.length})</h2>
          <ul className="mt-2 max-h-72 overflow-y-auto divide-y divide-[var(--border)]">
            {matches.map(m => <li key={m.slug+m.title+m.step}>
              <Link prefetch={false} className="flex flex-wrap items-center justify-between gap-2 py-3" href={`/learn/guide/${m.slug}/${chapterPath(m.title)}#step-${m.step}`}>
                <strong>{m.topic}</strong><small>{m.slug.toUpperCase()} · {m.title} →</small>
              </Link>
            </li>)}
          </ul>
        </section>}
        {!query && selectedTrack === "all" && <EdThonSpotlight/>}
        {labs.length > 0 &&
        <section aria-labelledby="visual-courses-title" className="space-y-4 border-b border-blue-100 pb-6">
          <h2 id="visual-courses-title" className="text-2xl font-semibold text-slate-950">Visual labs</h2>
          <p className="text-sm text-slate-600">Read a chapter, explore the model and take the quiz.</p>
          <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
            {labs.map(([slug, course]) => (
              <li key={slug} className="border-b border-blue-100">
                <Link href={`/learn/visual/${slug}`} className="block rounded-md py-4 hover:text-blue-800">
                  <h3 className="flex items-center justify-between gap-2 text-base font-semibold">{course.title}<ArrowRight aria-hidden="true" className="size-4 shrink-0 text-blue-700" /></h3>
                  <p className="mt-1 text-sm text-slate-600">{course.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>}

        {/* Course Catalog Grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            <div className="col-span-full py-16 text-center text-slate-400 text-xs">
              Loading EdLearn practical tracks...
            </div>
          ) : catalogError ? (
            <p role="alert">Practice tracks couldn’t load. <button onClick={() => setCatalogAttempt(n => n + 1)} className="underline">Retry</button></p>
          ) : filteredCourses.length === 0 ? labs.length || matches.length ? null : (
            <div className="col-span-full py-16 text-center text-slate-400 text-sm">
              No matching courses found.
            </div>
          ) : (
            filteredCourses.map((course) => (
              <div
                key={course.slug}
                className="group flex flex-col justify-between border-b border-blue-100 py-5"
              >
                <div className="space-y-4">
                  {/* Top Track & Level Badge */}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-blue-200">
                      {course.track} Track
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="w-3 h-3 text-[#2563EB]" />
                      <span>{course.estimatedHours} hrs</span>
                    </span>
                  </div>

                  {/* Icon & Title */}
                  <div className="flex items-start gap-3">
                    <div 
                      className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                      style={{ backgroundColor: `${course.color}15`, color: course.color }}
                    >
                      {getTrackIcon(course.icon)}
                    </div>
                    <div>
                      <h2 className="text-base font-black font-display text-slate-900 group-hover:text-[#2563EB] transition-colors leading-snug">
                        {course.title}
                      </h2>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                        {course.tagline}
                      </p>
                    </div>
                  </div>

                </div>

                {/* Bottom Progress & CTA */}
                <div className="pt-5 border-t border-blue-100 mt-5 space-y-3">
                  {progressAvailable ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        {course.progress.completedLessons}/{course.progress.totalLessons} Lessons
                      </span>
                      <span className="font-bold text-slate-700">
                        {course.progress.percentage}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${course.progress.percentage}%`,
                          backgroundColor: course.color,
                        }}
                      />
                    </div>
                  </div>
                  ) : <p className="text-sm text-slate-600">Saved progress unavailable</p>}

                  {/* Action Link */}
                  <Link
                    href={`/learn/${course.slug}`}
                    className="w-full py-2.5 rounded-2xl bg-slate-900 hover:bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    <span>{course.progress.percentage > 0 ? "Continue Course" : "Start Course"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
