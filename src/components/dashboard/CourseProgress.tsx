"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Course = {
  slug: string;
  title: string;
  progress: {
    completedLessons: number;
    totalLessons: number;
    percentage: number;
    currentLessonId?: string;
  };
};

export default function CourseProgress({ userId }: { userId: string }) {
  const [catalog, setCatalog] = useState<{ courses: Course[]; progressAvailable: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/edlearn/catalog", { signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.courses)) throw new Error("Catalog unavailable");
        if (!controller.signal.aborted) setCatalog(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [userId]);

  return (
    <section aria-labelledby="dashboard-courses-title" className="space-y-3 border-b border-blue-100 pb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="dashboard-courses-title" className="text-xl font-semibold">Your courses</h2>
        <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800" href="/learn">All courses</Link>
      </div>
      {!catalog && <p role="status" className="text-sm text-slate-600">{failed ? "Courses are temporarily unavailable." : "Loading courses…"}</p>}
      {catalog && !catalog.progressAvailable && <p role="status" className="text-sm text-slate-600">Saved progress is temporarily unavailable.</p>}
      <ul className="divide-y divide-blue-100">
        {catalog?.courses.map(({ slug, title, progress }) => (
          <li key={slug} className="py-3">
            <Link href={catalog.progressAvailable && progress.completedLessons > 0 && progress.percentage < 100 && progress.currentLessonId
              ? "/learn/" + slug + "/" + progress.currentLessonId : "/learn/" + slug}
              className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md text-sm font-semibold text-blue-900 hover:underline">
              <span>{title}</span>
              {catalog.progressAvailable && <span className="font-normal tabular-nums text-slate-700">{progress.completedLessons}/{progress.totalLessons} lessons · {progress.percentage}%</span>}
            </Link>
            {catalog.progressAvailable && <progress aria-label={title + " completion"} value={progress.percentage} max={100} className="h-2 w-full accent-blue-700" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
