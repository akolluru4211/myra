import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { jsPDF } from "jspdf";
import type { ResumeStructuredContent } from "./ats-analyzer";

export function exportResumeToText(title: string, c: ResumeStructuredContent): string {
  const p = c.personalInfo || {};
  const out: string[] = [
    p.fullName || title,
    [p.email, p.phone, p.location, p.linkedin, p.github].filter(Boolean).join(" | "),
    "",
  ];
  if (c.summary) out.push("SUMMARY", c.summary, "");
  if (c.skills?.length) out.push("TECHNICAL SKILLS", c.skills.join(", "), "");
  if (c.experience?.length) {
    out.push("EXPERIENCE");
    for (const e of c.experience) {
      out.push(`${e.role} — ${e.company} (${e.duration || ""})`);
      for (const b of e.bullets || []) out.push(`  - ${b}`);
    }
    out.push("");
  }
  if (c.projects?.length) {
    out.push("PROJECTS");
    for (const pr of c.projects) {
      out.push(`${pr.name}${pr.techStack?.length ? ` [${pr.techStack.join(", ")}]` : ""}`);
      if (pr.description) out.push(`  ${pr.description}`);
      for (const b of pr.bullets || []) out.push(`  - ${b}`);
    }
    out.push("");
  }
  if (c.education?.length) {
    out.push("EDUCATION");
    for (const ed of c.education) {
      out.push(`${ed.degree} — ${ed.institution} (${ed.year || ""})`);
    }
  }
  return out.join("\n");
}

export function exportResumeToMarkdown(title: string, c: ResumeStructuredContent): string {
  const p = c.personalInfo || {};
  const out: string[] = [
    `# ${p.fullName || title}`,
    [p.email, p.phone, p.location, p.linkedin, p.github].filter(Boolean).join(" | "),
    "",
  ];
  if (c.summary) out.push("## Summary", c.summary, "");
  if (c.skills?.length) out.push("## Technical Skills", c.skills.join(", "), "");
  if (c.experience?.length) {
    out.push("## Experience");
    for (const e of c.experience) {
      out.push(`### ${e.role} — ${e.company} (${e.duration || ""})`);
      for (const b of e.bullets || []) out.push(`- ${b}`);
    }
    out.push("");
  }
  if (c.projects?.length) {
    out.push("## Projects");
    for (const pr of c.projects) {
      out.push(`### ${pr.name}`);
      if (pr.description) out.push(pr.description);
      for (const b of pr.bullets || []) out.push(`- ${b}`);
    }
    out.push("");
  }
  if (c.education?.length) {
    out.push("## Education");
    for (const ed of c.education) out.push(`- **${ed.degree}** — ${ed.institution} (${ed.year || ""})`);
  }
  return out.join("\n");
}

export function exportResumeToHtml(title: string, c: ResumeStructuredContent): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const p = c.personalInfo || {};
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(p.fullName || title)}</title>
<style>body{font-family:Arial,sans-serif;max-width:800px;margin:32px auto;color:#111;line-height:1.5}h1{margin-bottom:4px}h2{border-bottom:1px solid #ccc;padding-bottom:4px;margin-top:20px;font-size:14px;text-transform:uppercase}</style>
</head><body>
<h1>${esc(p.fullName || title)}</h1>
<p>${esc([p.email, p.phone, p.location, p.linkedin, p.github].filter(Boolean).join(" | "))}</p>
${c.summary ? `<h2>Summary</h2><p>${esc(c.summary)}</p>` : ""}
${c.skills?.length ? `<h2>Technical Skills</h2><p>${esc(c.skills.join(", "))}</p>` : ""}
${c.experience?.length ? `<h2>Experience</h2>${c.experience.map((e) => `<p><strong>${esc(e.role)}</strong> — ${esc(e.company)} (${esc(e.duration || "")})</p><ul>${(e.bullets || []).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`).join("")}` : ""}
${c.projects?.length ? `<h2>Projects</h2>${c.projects.map((pr) => `<p><strong>${esc(pr.name)}</strong></p><p>${esc(pr.description || "")}</p><ul>${(pr.bullets || []).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`).join("")}` : ""}
${c.education?.length ? `<h2>Education</h2>${c.education.map((ed) => `<p><strong>${esc(ed.degree)}</strong> — ${esc(ed.institution)} (${esc(ed.year || "")})</p>`).join("")}` : ""}
</body></html>`;
}

export async function exportResumeToDocxBuffer(title: string, c: ResumeStructuredContent): Promise<Buffer> {
  const p = c.personalInfo || {};
  const children: Paragraph[] = [
    new Paragraph({ text: p.fullName || title, heading: HeadingLevel.TITLE }),
    new Paragraph({
      children: [new TextRun([p.email, p.phone, p.location, p.linkedin, p.github].filter(Boolean).join(" | "))],
    }),
  ];

  if (c.summary) {
    children.push(new Paragraph({ text: "SUMMARY", heading: HeadingLevel.HEADING_2 }), new Paragraph(c.summary));
  }
  if (c.skills?.length) {
    children.push(new Paragraph({ text: "TECHNICAL SKILLS", heading: HeadingLevel.HEADING_2 }), new Paragraph(c.skills.join(", ")));
  }
  if (c.experience?.length) {
    children.push(new Paragraph({ text: "EXPERIENCE", heading: HeadingLevel.HEADING_2 }));
    for (const e of c.experience) {
      children.push(new Paragraph({ children: [new TextRun({ text: `${e.role} — ${e.company} (${e.duration || ""})`, bold: true })] }));
      for (const b of e.bullets || []) children.push(new Paragraph({ text: b, bullet: { level: 0 } }));
    }
  }
  if (c.projects?.length) {
    children.push(new Paragraph({ text: "PROJECTS", heading: HeadingLevel.HEADING_2 }));
    for (const pr of c.projects) {
      children.push(new Paragraph({ children: [new TextRun({ text: pr.name, bold: true })] }));
      if (pr.description) children.push(new Paragraph(pr.description));
      for (const b of pr.bullets || []) children.push(new Paragraph({ text: b, bullet: { level: 0 } }));
    }
  }
  if (c.education?.length) {
    children.push(new Paragraph({ text: "EDUCATION", heading: HeadingLevel.HEADING_2 }));
    for (const ed of c.education) {
      children.push(new Paragraph(`${ed.degree} — ${ed.institution} (${ed.year || ""})`));
    }
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}

export function exportResumeToPdfBuffer(title: string, c: ResumeStructuredContent): Buffer {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const text = exportResumeToText(title, c);
  const lines = doc.splitTextToSize(text, 515);
  let y = 48;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  for (const line of lines) {
    if (y > 790) {
      doc.addPage();
      y = 48;
    }
    doc.text(line, 40, y);
    y += 14;
  }
  const ab = doc.output("arraybuffer");
  return Buffer.from(ab);
}
