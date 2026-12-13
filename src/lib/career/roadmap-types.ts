export interface RoadmapMilestone {
  id: string;
  horizon: "1_year" | "3_year" | "5_year";
  monthIndex: number;
  monthRangeLabel: string;
  title: string;
  description: string;
  skillTags: string[];
  recommendedResource?: {
    title: string;
    href: string;
  };
  isCompleted: boolean;
  completedAt?: string;
}

export interface CareerRoadmapData {
  id: string;
  userId: string;
  targetRole: string;
  currentLevel: string;
  summary: string;
  milestones: RoadmapMilestone[];
  generatedAt: string;
}

export const TARGET_ROLE_OPTIONS = [
  "Cloud Native DevOps & Platform Engineer",
  "Full-Stack Web Architect (TypeScript/Next.js/Postgres)",
  "Backend & Distributed Systems Engineer (Go/Java)",
  "AI & Large Language Model Application Engineer",
  "Data Engineer & Real-Time Analytics Specialist",
  "Cybersecurity & Cloud Security Engineer",
  "Product Engineering & Technical Founder Track"
];
