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
<style>body{font-family:Times New Roman,serif;max-width:700px;margin:32px auto;color:#111;line-height:1.5}h1{text-align:center;margin-bottom:4px}h1+p{text-align:center}h2{border-bottom:1px solid #ccc;padding-bottom:4px;margin-top:20px;font-size:14px;text-transform:uppercase}</style>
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
  const margin=48, width=499, bottom=790;
  let y=48;
  const room=(height:number)=>{if(y+height>bottom){doc.addPage();y=48;}};
  const line=(text:string,bold=false,center=false,size=11)=>{
    doc.setFont("times",bold?"bold":"normal");doc.setFontSize(size);
    const lines=doc.splitTextToSize(text,width) as string[];
    for(const value of lines){room(14);doc.text(value,center?297.5:margin,y,center?{align:"center"}:undefined);y+=14;}
  };
  const section=(label:string)=>{room(45);y+=10;line(label,true);doc.setDrawColor(0);doc.setLineWidth(.5);doc.line(margin,y-9,margin+width,y-9);y+=5;};
  const p=c.personalInfo||{};
  line(p.fullName||title,true,true,16);
  line([p.location,p.email,p.phone].filter(Boolean).join(" | "),false,true,10);
  if(p.linkedin||p.github)line([p.linkedin,p.github].filter(Boolean).join(" | "),false,true,10);
  if(c.summary){section("Professional Summary");line(c.summary);}
  if(c.skills?.length){section("Technical Skills");line(c.skills.join(", "));}
  if(c.experience?.length){section("Professional Experience");for(const e of c.experience){room(42);line(e.company,true);line([e.role,e.duration].filter(Boolean).join(" | "));for(const b of e.bullets||[])line("- "+b);y+=5;}}
  if(c.projects?.length){section("Portfolio Projects");for(const p of c.projects){room(42);line(p.name,true);if(p.techStack?.length)line("Tech Stack: "+p.techStack.join(" | "));if(p.description)line(p.description);for(const b of p.bullets||[])line("- "+b);y+=5;}}
  if(c.education?.length){section("Education");for(const e of c.education){room(28);line(e.institution,true);line([e.degree,e.year].filter(Boolean).join(" | "));}}
  return Buffer.from(doc.output("arraybuffer"));
}
