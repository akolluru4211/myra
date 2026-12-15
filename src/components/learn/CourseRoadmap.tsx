import Link from "next/link";
import { getCourseRoadmap, chapterPath } from "@/lib/learn/course-roadmaps";

export default function CourseRoadmap({ slug }: { slug: string }) {
  const units = getCourseRoadmap(slug);
  if (!units.length) return null;

  return (
    <section aria-labelledby="course-roadmap" className="space-y-4">
      <h2 id="course-roadmap" className="text-xl font-semibold">Step-by-step lessons</h2>
      <ol className="divide-y divide-[var(--border)] border-y border-border">
        {units.map(([title, topics, practice], index) => (
          <li key={title}>
            <details open={index === 0}>
              <summary className="cursor-pointer py-3 font-semibold text-[var(--brand)]">{index + 1}. {title}</summary>
              <div className="space-y-3 pb-4 pl-4 text-sm leading-relaxed">
                <Link className="inline-flex items-center font-semibold underline" href={`/learn/guide/${slug}/${chapterPath(title)}`}>Read chapter →</Link>
                <ul className="grid gap-x-8 sm:grid-cols-2">
                  {topics.map((topic,i) => <li key={topic}><Link prefetch={false} className="flex items-center py-2 hover:underline" href={`/learn/guide/${slug}/${chapterPath(title)}#step-${i+1}`}>{i+1}. {topic}</Link></li>)}
                </ul>
                <p><strong>Try it:</strong> {practice}</p>
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
