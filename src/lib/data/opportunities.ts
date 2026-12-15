export type OpportunityCategory = "hackathons" | "internships" | "jobs";

export interface Opportunity {
  id: string;
  title: string;
  organization: string;
  location: string;
  url: string;
  deadline?: string;
  source?: "Greenhouse" | "Ashby";
  employmentType?: "internship" | "job";
  summary?: string;
  eligibility?: string;
  teamSize?: string;
  prize?: string;
}

const hackathons: (Opportunity & { deadline: string })[] = [
  {
    id: "pict-techfiesta-2027",
    title: "TechFiesta 2027",
    organization: "Pune Institute of Computer Technology",
    location: "Pune, India",
    url: "https://techfiesta.pict.edu/registration",
    deadline: "2026-12-15T23:59:00+05:30",
    teamSize: "1–6",
    summary: "The team leader registers and pays ₹600 per team. Submit your idea presentation by 20 December.",
  },
];

export function getOpenHackathons() {
  const now = Date.now();
  const closingTime = (deadline: string) => Date.parse(
    deadline.length === 10 ? deadline + "T23:59:59Z" : deadline,
  );
  return hackathons
    .filter(({ deadline }) => closingTime(deadline) > now)
    .sort((a, b) => closingTime(a.deadline) - closingTime(b.deadline));
}
