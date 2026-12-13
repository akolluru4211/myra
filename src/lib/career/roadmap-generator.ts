import { UniversalAI } from "@/lib/ai/universal-ai";
import { getDbPool, queryDb } from "@/lib/db-server";
import { TARGET_ROLE_OPTIONS, type CareerRoadmapData, type RoadmapMilestone } from "./roadmap-types";

export async function generateCareerRoadmap(params: {
  userId: string;
  targetRole: string;
  currentLevel?: string;
  academicYear?: string;
}): Promise<CareerRoadmapData> {
  const { userId, targetRole, currentLevel = "Foundational", academicYear = "3rd Year" } = params;

  let summary = "Start with the requirements for " + targetRole + ", build evidence of your skills, and revisit your plan as you gain experience.";
  let rawMilestones: Omit<RoadmapMilestone, "id" | "isCompleted">[] = [
    { horizon: "1_year", monthIndex: 1, monthRangeLabel: "Month 1", title: "Map the requirements", description: "Compare three role descriptions or program requirements for " + targetRole + " and identify two skills to work on first.", skillTags: ["Planning"] },
    { horizon: "1_year", monthIndex: 3, monthRangeLabel: "Month 3", title: "Complete a practice project", description: "Choose a small assignment, case study, or supervised project that demonstrates one priority skill. Record the outcome and feedback.", skillTags: ["Practice"] },
    { horizon: "1_year", monthIndex: 6, monthRangeLabel: "Month 6", title: "Get feedback", description: "Ask a mentor or instructor to review your work and identify the next skill gap.", skillTags: ["Reflection"] },
    { horizon: "3_year", monthIndex: 18, monthRangeLabel: "Month 18", title: "Apply your skills", description: "Pursue a placement, supervised role, research project, or other field-appropriate experience.", skillTags: ["Experience"] },
    { horizon: "5_year", monthIndex: 42, monthRangeLabel: "Month 42", title: "Choose a specialization", description: "Review your strongest work and identify an area to deepen through further study or greater responsibility.", skillTags: ["Career growth"] },
  ];

  // Preserve the detailed engineering track without assigning it to other disciplines.
  if (TARGET_ROLE_OPTIONS.includes(targetRole)) {
    rawMilestones = [
      // 1-Year Horizon
      {
        horizon: "1_year",
        monthIndex: 1,
        monthRangeLabel: "Months 1 - 2",
        title: "Algorithmic Intuition & Language Mastery",
        description: "Solidify data structures (HashMaps, Two Pointers, Trees) and write idiomatic modern TypeScript or Go.",
        skillTags: ["DSA", "Time Complexity", "TypeScript", "Clean Code"],
        recommendedResource: { title: "DSA Studio & Arena", href: "/dsa" }
      },
      {
        horizon: "1_year",
        monthIndex: 3,
        monthRangeLabel: "Months 3 - 4",
        title: "Relational Modeling & Production APIs",
        description: "Design 3NF relational schemas, implement ACID database transactions, indexing, and REST/gRPC endpoints.",
        skillTags: ["PostgreSQL", "Prisma/Drizzle", "API Design", "RLS"],
        recommendedResource: { title: "Interactive Courses", href: "/learn" }
      },
      {
        horizon: "1_year",
        monthIndex: 5,
        monthRangeLabel: "Months 5 - 6",
        title: "First Flagship Engineering Project",
        description: "Build an end-to-end full-stack application featuring authentication, background queues, and rate-limiting.",
        skillTags: ["Full-Stack", "Redis Queues", "Next.js", "Docker"],
        recommendedResource: { title: "Project Studio Briefs", href: "/projects" }
      },
      {
        horizon: "1_year",
        monthIndex: 7,
        monthRangeLabel: "Months 7 - 8",
        title: "Collaborative Team Sprint & Git Flow",
        description: "Participate in an EdBuild squad, conduct peer pull request reviews, and set up continuous integration pipelines.",
        skillTags: ["GitHub Actions", "CI/CD", "Team Git", "Agile"],
        recommendedResource: { title: "EdBuild Squads", href: "/edbuild" }
      },
      {
        horizon: "1_year",
        monthIndex: 9,
        monthRangeLabel: "Months 9 - 10",
        title: "Harvard-Format ATS Resume & Portfolio",
        description: "Construct single-column quantifiable impact resumes and launch your personal live engineering portfolio.",
        skillTags: ["ATS Optimization", "STAR Impact", "Tech Portfolio"],
        recommendedResource: { title: "ATS Resume Builder", href: "/resumes" }
      },
      {
        horizon: "1_year",
        monthIndex: 11,
        monthRangeLabel: "Months 11 - 12",
        title: "AI Mock Technical Interviews & Drive Applications",
        description: "Conduct adaptive behavioral and technical interview simulations with Myra AI, and apply to top tier placements.",
        skillTags: ["System Design Warmup", "STAR Behavioral", "Mock Interviews"],
        recommendedResource: { title: "AI Mock Interviews", href: "/interviews" }
      },

      // 3-Year Horizon
      {
        horizon: "3_year",
        monthIndex: 14,
        monthRangeLabel: "Year 2: Q1 - Q2",
        title: "Production Internship & High-Concurrency Systems",
        description: "Manage real-world traffic, optimize slow SQL queries, and implement Redis caching layers.",
        skillTags: ["Kafka/RabbitMQ", "Distributed Caching", "Postgres Indexing"],
        recommendedResource: { title: "Project Studio", href: "/projects" }
      },
      {
        horizon: "3_year",
        monthIndex: 20,
        monthRangeLabel: "Year 2: Q3 - Q4",
        title: "Distributed Microservices & Cloud Infrastructure",
        description: "Deploy containerized services on AWS/GCP with Kubernetes and observe services via Prometheus & Grafana.",
        skillTags: ["Kubernetes", "Terraform", "Observability", "Cloud SRE"],
        recommendedResource: { title: "System Architecture Projects", href: "/projects" }
      },
      {
        horizon: "3_year",
        monthIndex: 30,
        monthRangeLabel: "Year 3",
        title: "Own a product feature",
        description: "Transition from intern to core product contributor, driving feature specs from design document to release.",
        skillTags: ["RFC Writing", "Cross-Functional Comms", "System Scaling"],
        recommendedResource: { title: "Interview practice", href: "/interviews" }
      },

      // 5-Year Horizon
      {
        horizon: "5_year",
        monthIndex: 42,
        monthRangeLabel: "Year 4",
        title: "Senior SDE Track: Architectural Ownership",
        description: "Own large-scale multi-region services, lead incident post-mortems, and eliminate system bottlenecks.",
        skillTags: ["Staff Architecture", "High Availability", "Fault Tolerance"],
        recommendedResource: { title: "Career OS", href: "/career" }
      },
      {
        horizon: "5_year",
        monthIndex: 54,
        monthRangeLabel: "Year 5",
        title: "Mentor another developer",
        description: "Influence tech strategy across multiple squads, mentor junior hires, and contribute to major open source initiatives.",
        skillTags: ["Technical Strategy", "Mentorship", "Platform Governance"],
        recommendedResource: { title: "Member Directory", href: "/network" }
      }
    ];
  }

  // Attempt dynamic AI roadmap tailoring
  try {
    const prompt = `You are a student career advisor across academic and professional fields. Use the student’s field, and do not invent achievements, credentials, or prerequisites.
Create a tailored 1-year, 3-year, and 5-year career progression blueprint for a student aiming for:
Target Role: "${targetRole}"
Current Status: ${academicYear}, Level: ${currentLevel}.

Return valid JSON with exactly this structure:
{
  "summary": "2-sentence roadmap strategic vision",
  "milestones": [
    {
      "horizon": "1_year" | "3_year" | "5_year",
      "monthIndex": 1,
      "monthRangeLabel": "Months 1 - 2",
      "title": "Clear milestone name",
      "description": "Specific actionable outcomes",
      "skillTags": ["Skill1", "Skill2"]
    }
  ]
}
Include at least 6 milestones for 1_year, 3 milestones for 3_year, and 2 milestones for 5_year.`;

    const aiRes = await UniversalAI.complete({
      prompt,
      temperature: 0.3,
      maxTokens: 1800,
      responseFormat: "json"
    });

    const parsed = JSON.parse(aiRes.text);
    if (parsed.summary && Array.isArray(parsed.milestones) && parsed.milestones.length >= 6) {
      summary = parsed.summary;
      rawMilestones = parsed.milestones.map((m: any, idx: number) => ({
        horizon: m.horizon || (idx < 6 ? "1_year" : idx < 9 ? "3_year" : "5_year"),
        monthIndex: m.monthIndex || idx + 1,
        monthRangeLabel: m.monthRangeLabel || `Stage ${idx + 1}`,
        title: m.title,
        description: m.description,
        skillTags: m.skillTags || ["Engineering"],
        recommendedResource: { title: "Explore Module", href: "/career" }
      })).sort((a: RoadmapMilestone, b: RoadmapMilestone) => a.monthIndex - b.monthIndex);
    }
  } catch (err) {
    console.warn("[Career Roadmap AI generation fallback]:", err);
  }

  const stages = rawMilestones.map(({ monthRangeLabel, recommendedResource }) => ({
    monthRangeLabel,
    recommendedResource,
  }));
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const { rows: [saved] } = await client.query<{ id: string; created_at: Date }>(
      "INSERT INTO public.career_roadmaps (user_id, target_role, current_level, timeline_json) VALUES ($1,$2,$3,$4) RETURNING id, created_at",
      [userId, targetRole, currentLevel, JSON.stringify({ summary, stages })]
    );
    const milestones: RoadmapMilestone[] = [];
    for (const milestone of rawMilestones) {
      const { rows: [row] } = await client.query<{ id: string }>(
        "INSERT INTO public.career_roadmap_milestones (user_id, roadmap_id, horizon, month_index, title, description, skill_tags) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [userId, saved.id, milestone.horizon, milestone.monthIndex, milestone.title, milestone.description, milestone.skillTags]
      );
      milestones.push({ ...milestone, id: row.id, isCompleted: false });
    }
    await client.query("COMMIT");
    return { id: saved.id, userId, targetRole, currentLevel, summary, milestones, generatedAt: new Date(saved.created_at).toISOString() };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getActiveCareerRoadmap(userId: string): Promise<CareerRoadmapData | null> {
  const { rows: [roadmap] } = await queryDb<{
    id: string; target_role: string; current_level: string; timeline_json: { summary?: string; stages?: Pick<RoadmapMilestone, "monthRangeLabel" | "recommendedResource">[] }; created_at: Date;
  }>(
    "SELECT id, target_role, current_level, timeline_json, created_at FROM public.career_roadmaps WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
    [userId]
  );
  if (!roadmap) return null;

  const { rows } = await queryDb<{
    id: string; horizon: RoadmapMilestone["horizon"]; month_index: number; title: string;
    description: string | null; skill_tags: string[] | null; is_completed: boolean; completed_at: Date | null;
  }>(
    "SELECT id, horizon, month_index, title, description, skill_tags, is_completed, completed_at FROM public.career_roadmap_milestones WHERE roadmap_id = $1 AND user_id = $2 ORDER BY month_index, id",
    [roadmap.id, userId]
  );
  return {
    id: roadmap.id, userId, targetRole: roadmap.target_role, currentLevel: roadmap.current_level,
    summary: roadmap.timeline_json?.summary || "", generatedAt: new Date(roadmap.created_at).toISOString(),
    milestones: rows.map((row, index) => ({
      id: row.id, horizon: row.horizon, monthIndex: row.month_index,
      monthRangeLabel: roadmap.timeline_json?.stages?.[index]?.monthRangeLabel || "Month " + row.month_index,
      recommendedResource: roadmap.timeline_json?.stages?.[index]?.recommendedResource,
      title: row.title, description: row.description || "", skillTags: row.skill_tags || [],
      isCompleted: row.is_completed, completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : undefined,
    })),
  };
}

export async function toggleRoadmapMilestone({ milestoneId, isCompleted, userId }: {
  milestoneId: string; isCompleted: boolean; userId: string;
}): Promise<boolean> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(milestoneId)) return false;
  const { rows } = await queryDb(
    "UPDATE public.career_roadmap_milestones SET is_completed = $1, completed_at = CASE WHEN $1 THEN now() ELSE NULL END WHERE id = $2 AND user_id = $3 RETURNING id",
    [isCompleted, milestoneId, userId]
  );
  return rows.length === 1;
}
