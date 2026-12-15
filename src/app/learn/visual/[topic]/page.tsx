import Link from "next/link";
import { notFound } from "next/navigation";
import CourseRoadmap from "@/components/learn/CourseRoadmap";
import VisualLab from "@/components/learn/VisualLab";
import { visualCourses } from "@/lib/learn/visual-courses";
import { visualQuizChoices } from "@/lib/learn/visual-quiz";

export default function VisualCoursePage({ params }: { params: { topic: string } }) {
  if (!Object.prototype.hasOwnProperty.call(visualCourses, params.topic)) notFound();
  const topic = params.topic as keyof typeof visualCourses;
  const course = visualCourses[topic];

  return (
    <article className="mx-auto max-w-4xl space-y-6 pb-12">
      <Link href="/learn#visual-courses-title" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800">← All courses</Link>
      <header className="space-y-2">
        <h1 className="student-page-title text-slate-950">{course.title}</h1>
        <p className="text-base text-slate-700">{course.summary}</p>
      </header>
      <a href={`/api/edlearn/notes/${topic}`} download className="inline-flex min-h-11 items-center rounded-lg border border-blue-200 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50">Download PDF notes</a>
      <CourseRoadmap slug={topic} />
      <details open className="max-w-prose py-4 leading-7">
        <summary className="cursor-pointer font-semibold">Read the lesson</summary>
        <ol className="mt-4 grid list-decimal gap-4 pl-5">
          {course.steps.map(([title, description]) => (
            <li key={title} className="space-y-1">
              <h2 className="font-semibold text-slate-950">{title}</h2>
              <p className="text-sm leading-relaxed text-slate-700">{description}</p>
            </li>
          ))}
        </ol>
      </details>
      <div id="course-practice" className="scroll-mt-24"><VisualLab key={topic} topic={topic} steps={course.steps} question={course.question} answer={course.answer} choices={visualQuizChoices[topic]} /></div>
    </article>
  );
}
