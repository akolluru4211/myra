import { chapterFor } from "@/lib/learn/guide";
import { jsPDF } from "jspdf";
import { EDLEARN_COURSES } from "@/lib/learn/edlearn-courses";
import { courseReferences, getCourseRoadmap } from "@/lib/learn/course-roadmaps";
import { visualCourses } from "@/lib/learn/visual-courses";

export const runtime = "nodejs";

export function GET(_request: Request, { params }: { params: { slug: string } }) {
  const { slug } = params;
  const course = Object.hasOwn(EDLEARN_COURSES, slug) ? EDLEARN_COURSES[slug] : undefined;
  const lab = Object.hasOwn(visualCourses, slug) ? visualCourses[slug as keyof typeof visualCourses] : undefined;
  if (!course && !lab) return new Response("Course not found", { status: 404 });

  const title = course?.title ?? lab!.title;
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.setProperties({ title: title + " - EdWorld study notes", author: "EdWorld Co." });
  let y = 20;

  function write(value: string, size = 11, bold = false) {
    const text = value.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
      .replace(/→/g, "->").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/₹/g, "INR ")
      .replace(/−/g, "-").replace(/√/g, "sqrt ").replace(/÷/g, "/").replace(/×/g, " x ");
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(bold ? "#1e40af" : "#172033");
    const lines: string[] = pdf.splitTextToSize(text, 174);
    const height = size * 0.43;
    if (bold && y + height * (lines.length + 2) > 277) { pdf.addPage(); y = 20; }
    for (const line of lines) {
      if (y + height > 277) { pdf.addPage(); y = 20; }
      pdf.text(line, 18, y);
      y += height;
    }
    y += 3;
  }

  write("EdWorld Co.  /  Study notes", 11, true);
  write(title, 22, true);
  const roadmap = getCourseRoadmap(slug);
  if (roadmap.length) {
    write("Study roadmap", 15, true);
    for (const [level, topics, practice] of roadmap) {
      write(level, 12, true);
      const chapter = chapterFor(slug,level);
      if (chapter) write(chapter.diagram.join(" -> "));
      for (const topic of topics) write(topic + " - " + (chapter?.steps[topic] ?? ""));
      write("Try it: " + practice);
    }
  }
  if (course) {
    for (const unit of course.modules) {
      write(unit.title, 15, true);
      for (const lesson of unit.lessons) {
        write(lesson.title, 12, true);
        write(lesson.explanation);
        write("Example: " + lesson.workedExample.title + ". " + lesson.workedExample.explanation);
        write("Practice: " + lesson.practiceTask.prompt);
      }
    }
    const reference = courseReferences[slug];
    if (reference) { write("Reference", 12, true); write(reference); }
  } else if (lab) {
    write(lab.summary);
    for (const [label, detail] of lab.steps) { write(label, 14, true); write(detail); }
    write("Check your understanding", 14, true);
    write(lab.question);
    write("Answer: " + lab.answer);
  }

  for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor("#475569");
    pdf.text("EdWorld Co.  /  " + page, 18, 288);
  }

  return new Response(pdf.output("arraybuffer"), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="edworld-' + slug + '-notes.pdf"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
