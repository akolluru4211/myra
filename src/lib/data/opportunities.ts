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
    id: "hack-canada-2027",
    title: "Hack Canada 2027",
    organization: "Hack Canada",
    location: "Toronto, Canada",
    url: "https://app.hackcanada.org/",
    deadline: "2026-12-31",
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
