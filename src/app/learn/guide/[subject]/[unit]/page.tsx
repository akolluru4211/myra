import ConceptFigure from "@/components/learn/ConceptFigure";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseRoadmap, chapterPath } from "@/lib/learn/course-roadmaps";
import { chapterFor } from "@/lib/learn/guide";
import { visualCourses } from "@/lib/learn/visual-courses";

const practical: Record<string,string> = { dsa: "Data structures and algorithms", sql: "SQL", aptitude: "Aptitude" };

function Example({ labels }: {labels: string[]}) {
  return (
    <figure className="my-6 border-y border-[var(--border)] py-5">
      <figcaption className="mb-4 text-sm font-semibold">Worked example</figcaption>
      <ol className="flex flex-col items-center gap-2 sm:flex-row">
        {labels.map((label, i) => (
          <li key={i} className="flex w-full min-w-0 flex-col items-center gap-2 sm:flex-row">
            {i > 0 && <svg viewBox="0 0 36 24" aria-hidden="true" className="h-6 w-8 shrink-0 rotate-90 sm:rotate-0">
              <path d="M1 12H32M22 3L32 12L22 21" fill="none" stroke="var(--brand)" strokeWidth="2"/>
            </svg>}
            <span className="flex min-h-20 w-full min-w-0 flex-col items-center justify-center rounded-xl border border-border bg-background p-3 text-center font-medium [overflow-wrap:anywhere]">
              <small className="text-brand">{i+1}</small>{label}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export default function Guide({params}: {params:{subject:string;unit:string}}) {
  const {subject,unit} = params;
  const units = getCourseRoadmap(subject);
  const index = units.findIndex(([name]) => chapterPath(name) === unit);
  if (index < 0) notFound();
  const [title, topics, task] = units[index];
  const chapter = chapterFor(subject,title);
  if (!chapter) notFound();
  const lab = Object.hasOwn(visualCourses,subject) ? visualCourses[subject as keyof typeof visualCourses] : null;
  const back = lab ? "/learn/visual/"+subject : "/learn/"+subject;
  const path = (n:number) => "/learn/guide/"+subject+"/"+chapterPath(units[n][0]);
  return (
    <article className="mx-auto max-w-3xl px-1 py-4">
      <Link className="inline-flex items-center text-sm underline" href={back+"#course-roadmap"}>← {lab?.title ?? practical[subject]}</Link>
      <p className="mt-5 text-sm">Chapter {index+1} of {units.length}</p>
      <h1 className="mt-1">{title}</h1>
      <Example labels={chapter.diagram}/>
      <ConceptFigure title={title}/>
      <ol className="space-y-7">
        {topics.map((topic,i) => <li id={"step-"+(i+1)} className="scroll-mt-24" key={topic}>
          <h2>{i+1}. {topic}</h2>
          <p className="mt-2 max-w-prose text-base leading-7">{chapter.steps[topic]}</p>
        </li>)}
      </ol>
      {subject==="python" && index===1 && <pre className="mt-6 rounded-lg bg-background p-4"><code>{`def count_days(days):
    count = 0
    for minutes in days:
        if minutes >= 20:
            count += 1
    return count

print(count_days([10, 25, 30]))  # 2`}</code></pre>}
      {subject==="sql" && index===0 && <pre className="mt-6 rounded-lg bg-background p-4"><code>{`SELECT name AS student, score
FROM students
WHERE score >= 60
ORDER BY score DESC, id ASC;`}</code></pre>}
      <section className="my-8 border-y border-[var(--border)] py-5">
        <h2>Try it yourself</h2>
        <p className="my-3 text-base">{task}</p>
        <details><summary className="cursor-pointer py-2 text-[var(--brand)]">Recall the example’s final step</summary>
          <p>{chapter.diagram[0]} → {chapter.diagram[1]} → <strong>{chapter.diagram[2]}</strong></p>
        </details>
      </section>
      <nav aria-label="Chapter navigation" className="flex flex-wrap items-center justify-between gap-3">
        <Link className="inline-flex items-center" href={index ? path(index-1) : back}>← {index ? "Previous chapter" : "Course overview"}</Link>
        <Link className="btn-primary inline-flex items-center px-4 py-2" href={index+1<units.length ? path(index+1) : back+"#course-practice"}>
          {index+1<units.length ? "Next chapter" : lab ? "Open visual lab" : "Go to practice"} →
        </Link>
      </nav>
    </article>
  );
}
