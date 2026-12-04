import Link from "next/link";
import { notFound } from "next/navigation";
import { visualCourses } from "@/lib/learn/visual-courses";

export default function VisualCoursePage({ params }: { params: { topic: string } }) {
  if (!Object.prototype.hasOwnProperty.call(visualCourses, params.topic)) notFound();
  const course = visualCourses[params.topic as keyof typeof visualCourses];

  return (
    <article className="mx-auto max-w-4xl space-y-6 pb-12">
      <Link href="/learn#visual-courses-title" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800">← All courses</Link>
      <header className="space-y-2">
        <h1 className="text-3xl text-slate-950 sm:text-5xl">{course.title}</h1>
        <p className="text-base text-slate-700">{course.summary}</p>
      </header>
      <ol className="grid gap-3 md:grid-cols-3">
        {course.steps.map(([title, description], index) => (
          <li key={title} className="min-w-0 space-y-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <span className="grid size-8 place-items-center rounded-full bg-blue-700 text-sm font-semibold text-white">{index + 1}</span>
            <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
            <p className="text-sm leading-relaxed text-slate-800">{description}</p>
          </li>
        ))}
      </ol>
      <details className="rounded-xl border border-blue-200 bg-white p-4 text-slate-900">
        <summary className="cursor-pointer font-semibold">Quick check · {course.question}</summary>
        <p className="mt-3 text-sm text-slate-700">{course.answer}</p>
      </details>
    </article>
  );
}
