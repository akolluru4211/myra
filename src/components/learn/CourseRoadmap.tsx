import { getCourseRoadmap } from "@/lib/learn/course-roadmaps";

export default function CourseRoadmap({ slug }: { slug: string }) {
  const units = getCourseRoadmap(slug);
  if (!units.length) return null;

  return (
    <section aria-labelledby="course-roadmap" className="space-y-4">
      <h2 id="course-roadmap" className="text-xl font-semibold">What you’ll study</h2>
      <ol className="divide-y divide-[var(--border)] border-y border-border">
        {units.map(([title, topics, practice], index) => (
          <li key={title}>
            <details open={index === 0}>
              <summary className="cursor-pointer py-3 font-semibold text-[var(--brand)]">{title}</summary>
              <div className="space-y-3 pb-4 pl-4 text-sm leading-relaxed">
                <ul className="grid list-disc gap-x-8 gap-y-1 pl-5 sm:grid-cols-2">
                  {topics.map(topic => <li key={topic}>{topic}</li>)}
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
