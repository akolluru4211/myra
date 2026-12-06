import { jsPDF } from "jspdf";
import { EDLEARN_COURSES } from "@/lib/learn/edlearn-courses";
import { courseReferences, courseRoadmaps } from "@/lib/learn/course-roadmaps";
import { visualCourses } from "@/lib/learn/visual-courses";

export const runtime = "nodejs";

export function GET(_request: Request, { params }: { params: { slug: string } }) {
  const { slug } = params;
  const track = Object.hasOwn(courseRoadmaps, slug) ? slug as keyof typeof courseRoadmaps : undefined;
  const course = track ? EDLEARN_COURSES[track] : undefined;
  const lab = Object.hasOwn(visualCourses, slug) ? visualCourses[slug as keyof typeof visualCourses] : undefined;
  if (!course && !lab) return new Response("Course not found", { status: 404 });

  const title = course?.title ?? lab!.title;
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.setProperties({ title: title + " - EdWorld study notes", author: "EdWorld Co." });
  let y = 20;

  function write(value: string, size = 11, bold = false) {
    const text = value.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
      .replace(/→/g, "->").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/₹/g, "INR ");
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
  if (course && track) {
    write("Study roadmap", 15, true);
    for (const [level, topics, recap] of courseRoadmaps[track]) {
      write(level + " - " + topics, 12, true);
      write(recap);
    }
    for (const module of course.modules) {
      write(module.title, 15, true);
      for (const lesson of module.lessons) {
        write(lesson.title, 12, true);
        write(lesson.explanation);
        write("Example: " + lesson.workedExample.title + ". " + lesson.workedExample.explanation);
        write("Practice: " + lesson.practiceTask.prompt);
      }
    }
    write("Reference", 12, true);
    write(courseReferences[track]);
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
