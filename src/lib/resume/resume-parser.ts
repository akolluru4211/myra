import mammoth from "mammoth";
import type { ResumeStructuredContent } from "./ats-analyzer";

export async function extractTextFromResumeBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<{ text: string; fileType: "pdf" | "docx" | "txt"; isLikelyScanned?: boolean }> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".txt") || mimeType === "text/plain") {
    return { text: buffer.toString("utf8"), fileType: "txt" };
  }

  if (lower.endsWith(".docx") || mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    // ZIP magic bytes PK\x03\x04
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error("Invalid DOCX file signature.");
    }
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value || "", fileType: "docx" };
  }

  if (lower.endsWith(".pdf") || mimeType === "application/pdf") {
    // PDF magic bytes %PDF
    if (buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
      throw new Error("Invalid PDF file signature.");
    }
    const pdfParse = require("pdf-parse");
    const parsed = await pdfParse(buffer);
    const text = String(parsed?.text || "").trim();
    return {
      text,
      fileType: "pdf",
      isLikelyScanned: text.length < 40,
    };
  }

  throw new Error("Unsupported file format. Upload PDF, DOCX, or TXT.");
}

export function heuristicParseResumeText(rawText: string): ResumeStructuredContent {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(/(\+?\d[\d\s-]{8,15}\d)/);
  const linkedinMatch = rawText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s)]+/i);
  const githubMatch = rawText.match(/https?:\/\/(?:www\.)?github\.com\/[^\s)]+/i);

  const skillsLine = lines.find((l) => /^skills[:\s]/i.test(l));
  const skills = skillsLine
    ? skillsLine.replace(/^skills[:\s]*/i, "").split(/[,|•]/).map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    personalInfo: {
      fullName: lines[0] && !lines[0].includes("@") ? lines[0].slice(0, 80) : "",
      email: emailMatch?.[0] || "",
      phone: phoneMatch?.[0] || "",
      linkedin: linkedinMatch?.[0] || "",
      github: githubMatch?.[0] || "",
    },
    summary: lines.slice(1, 5).join(" ").slice(0, 500),
    skills,
    education: [],
    experience: [],
    internships: [],
    projects: [],
    certifications: [],
    achievements: [],
  };
}
