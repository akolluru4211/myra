export interface ResumeStructuredContent {
  personalInfo?: {
    fullName?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
  };
  summary?: string;
  education?: { institution: string; degree: string; year?: string; gpa?: string }[];
  skills?: string[];
  experience?: { company: string; role: string; duration?: string; bullets: string[] }[];
  internships?: { company: string; role: string; duration?: string; bullets: string[] }[];
  projects?: { name: string; techStack?: string[]; description?: string; bullets?: string[]; url?: string }[];
  certifications?: { name: string; issuer?: string; year?: string }[];
  achievements?: string[];
  publications?: string[];
  languages?: string[];
  volunteer?: { organization: string; role: string; duration?: string; description?: string }[];
  customSections?: { title: string; items: string[] }[];
}

export interface ATSAnalysisResult {
  overallScore: number;
  readabilityScore: number;
  breakdown: {
    contactInfo: number;
    standardHeadings: number;
    skillCoverage: number;
    measurableAchievements: number;
    experienceAndProjects: number;
    summaryQuality: number;
  };
  strengths: string[];
  improvements: string[];
  disclaimer: string;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "will", "have", "are", "you",
  "our", "work", "team", "role", "experience", "skills", "years", "using", "able", "strong",
  "good", "must", "should", "into", "about", "across", "within", "such", "other", "more",
]);

export function flattenResumeText(content: ResumeStructuredContent): string {
  const parts: string[] = [];
  const p = content.personalInfo || {};
  if (p.fullName) parts.push(p.fullName);
  if (p.email) parts.push(p.email);
  if (p.phone) parts.push(p.phone);
  if (content.summary) parts.push(content.summary);
  if (content.skills?.length) parts.push(content.skills.join(" "));
  for (const e of content.education || []) parts.push(`${e.institution} ${e.degree}`);
  for (const x of [...(content.experience || []), ...(content.internships || [])]) {
    parts.push(`${x.company} ${x.role} ${(x.bullets || []).join(" ")}`);
  }
  for (const pr of content.projects || []) {
    parts.push(`${pr.name} ${pr.description || ""} ${(pr.bullets || []).join(" ")} ${(pr.techStack || []).join(" ")}`);
  }
  for (const c of content.certifications || []) parts.push(`${c.name} ${c.issuer || ""}`);
  if (content.achievements?.length) parts.push(content.achievements.join(" "));
  if (content.publications?.length) parts.push(content.publications.join(" "));
  return parts.join("\n");
}

export function analyzeResumeATS(content: ResumeStructuredContent): ATSAnalysisResult {
  const p = content.personalInfo || {};
  let contactInfo = 0;
  if (p.fullName?.trim()) contactInfo += 4;
  if (p.email?.includes("@")) contactInfo += 4;
  if (p.phone?.trim()) contactInfo += 4;
  if (p.linkedin?.trim() || p.github?.trim() || p.portfolio?.trim()) contactInfo += 3;

  let standardHeadings = 0;
  if (content.summary?.trim()) standardHeadings += 3;
  if ((content.education || []).length > 0) standardHeadings += 4;
  if ((content.skills || []).length > 0) standardHeadings += 4;
  if ((content.experience || []).length + (content.internships || []).length + (content.projects || []).length > 0) {
    standardHeadings += 4;
  }

  const skillCount = (content.skills || []).filter((s) => s.trim().length > 0).length;
  const skillCoverage = Math.min(20, skillCount * 2);

  const allBullets = [
    ...(content.experience || []).flatMap((e) => e.bullets || []),
    ...(content.internships || []).flatMap((i) => i.bullets || []),
    ...(content.projects || []).flatMap((pr) => pr.bullets || []),
    ...(content.achievements || []),
  ];
  const quantifiedBullets = allBullets.filter((b) => /\d+%|\d+\+|\$\d+|\d+x|\b\d{2,}\b/i.test(b));
  const measurableAchievements = Math.min(20, quantifiedBullets.length * 5);

  const projectCount = (content.projects || []).length;
  const expCount = (content.experience || []).length + (content.internships || []).length;
  const experienceAndProjects = Math.min(20, expCount * 7 + projectCount * 5);

  const summaryWords = (content.summary || "").trim().split(/\s+/).filter(Boolean).length;
  const summaryQuality = summaryWords >= 20 && summaryWords <= 85 ? 10 : summaryWords > 5 ? 6 : 0;

  const overallScore = Math.min(
    100,
    contactInfo + standardHeadings + skillCoverage + measurableAchievements + experienceAndProjects + summaryQuality
  );

  const totalWords = flattenResumeText(content).trim().split(/\s+/).filter(Boolean).length;
  const readabilityScore = totalWords >= 150 && totalWords <= 750 ? 90 : totalWords >= 60 ? 70 : 40;

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (contactInfo >= 12) strengths.push("Complete contact details and professional links.");
  else improvements.push("Add full name, email, phone, and LinkedIn/GitHub links.");

  if (skillCount >= 6) strengths.push(`Strong technical skill coverage (${skillCount} skills listed).`);
  else improvements.push("List at least 6-10 relevant technical skills for ATS keyword parsing.");

  if (quantifiedBullets.length >= 2) strengths.push("Includes measurable achievements and numeric impact.");
  else improvements.push("Add quantifiable metrics (e.g. %, latency, users, revenue) to bullet points.");

  if (summaryQuality === 10) strengths.push("Concise, well-scoped professional summary.");
  else improvements.push("Write a 20-80 word summary tailored to your target role.");

  return {
    overallScore,
    readabilityScore,
    breakdown: {
      contactInfo,
      standardHeadings,
      skillCoverage,
      measurableAchievements,
      experienceAndProjects,
      summaryQuality,
    },
    strengths,
    improvements,
    disclaimer: "Estimated ATS compatibility assessment only; does not guarantee shortlisting by any employer.",
  };
}

export function matchResumeToJD(content: ResumeStructuredContent, jobDescription: string) {
  const resumeText = flattenResumeText(content).toLowerCase();
  const resumeSkills = new Set((content.skills || []).map((s) => s.toLowerCase().trim()));

  const jdTokens = Array.from(
    new Set(
      jobDescription
        .toLowerCase()
        .replace(/[^a-z0-9+#.\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    )
  ).slice(0, 60);

  const matchingSkills: string[] = [];
  const missingKeywords: string[] = [];

  for (const token of jdTokens) {
    if (resumeSkills.has(token) || resumeText.includes(token)) {
      matchingSkills.push(token);
    } else {
      missingKeywords.push(token);
    }
  }

  const matchScore = jdTokens.length > 0 ? Math.round((matchingSkills.length / jdTokens.length) * 100) : 0;

  return {
    matchScore,
    matchingSkills: matchingSkills.slice(0, 20),
    missingKeywords: missingKeywords.slice(0, 20),
    recommendations: [
      "Only add missing keywords that reflect your genuine experience and completed projects.",
      "Mirror exact phrasing from the job description in your summary and project bullets where truthful.",
    ],
    disclaimer: "Keyword alignment estimate only. Never add skills or qualifications you do not possess.",
  };
}
