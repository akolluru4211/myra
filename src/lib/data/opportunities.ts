export type OpportunityCategory = "hackathons" | "internships" | "jobs";

export interface Opportunity {
  id: string;
  title: string;
  organization: string;
  location: string;
  url: string;
  deadline?: string;
  source?: "Unstop" | "Greenhouse" | "Ashby";
  employmentType?: "internship" | "job";
  summary?: string;
  eligibility?: string;
  teamSize?: string;
  prize?: string;
}

export const hackathonDirectories = [
  { name: "Unstop", url: "https://unstop.com/hackathons" },
  { name: "Devpost", url: "https://devpost.com/hackathons/" },
  { name: "Devfolio", url: "https://devfolio.co/explore" },
  { name: "Major League Hacking", url: "https://mlh.io/seasons/2027/events" },
];

const hackathons: (Opportunity & { deadline: string })[] = [
  {
    id: "twilio-voice-ai-2027",
    title: "Twilio Voice AI Hackathon",
    organization: "Twilio",
    location: "Online",
    url: "https://twilio.devpost.com/",
    deadline: "2027-01-25T17:00:00-08:00",
    summary: "Build a voice agent that helps callers complete a real task using Twilio.",
  },
  {
    id: "forgehacks-december-2026",
    title: "ForgeHacks December 2026",
    organization: "ForgeHacks",
    location: "Online",
    url: "https://forgehacks-december-2026.devpost.com/",
    deadline: "2026-12-19T17:00:00Z",
    summary: "Register before the December 19 kickoff to build an AI project addressing a real problem. Submit by December 27 at noon Eastern time.",
    teamSize: "1–4 students",
  },
  {
    id: "unstop-1806122",
    title: "DeFy’27",
    organization: "VIT Chennai",
    location: "Online qualifier and Chennai final",
    url: "https://unstop.com/hackathons/defy27-vellore-institute-of-technology-vit-chennai-1806122",
    deadline: "2026-12-15T23:59:00+05:30",
    source: "Unstop",
    summary: "Pitch a Web3 project online. Shortlisted teams build their prototypes during a 24-hour campus final.",
  },
  {
    id: "unstop-1827472",
    title: "Finance Next Hackathon 2026",
    organization: "Proton Solutions",
    location: "Online",
    url: "https://unstop.com/hackathons/finance-next-hackathon-2026-proton-solutions-1827472",
    deadline: "2026-12-30T18:30:00Z",
    source: "Unstop",
  },
  {
    id: "unstop-1799091",
    title: "Hacksmart 2.0",
    organization: "Battery Smart and Geek Room",
    location: "Gurugram, India",
    url: "https://unstop.com/hackathons/hacksmart-20-geek-room-1799091",
    deadline: "2026-12-15T18:29:00Z",
    source: "Unstop",
    summary: "Build solutions for electric mobility and battery swapping. Finale dates are to be announced.",
    teamSize: "1–4 participants",
  },
  {
    id: "unstop-1826867",
    title: "UNIVION: CHRONOS DE NOVO",
    organization: "SIEEDS Foundation",
    location: "Hybrid · New Delhi, India",
    url: "https://unstop.com/hackathons/univion-chronos-de-novo-sieeds-1826867",
    deadline: "2026-12-26T00:00:00+05:30",
    source: "Unstop",
    summary: "Submit an idea online for a chance to attend the January 15–16 finale at IIT Delhi.",
    eligibility: "Undergraduate and postgraduate students in India",
  },
  {
    id: "unstop-1814814",
    title: "BUILDFEST 2026",
    organization: "Learnix Labs",
    location: "Online · India",
    url: "https://unstop.com/hackathons/buildfest-2026-learnix-labs-1814814",
    deadline: "2026-12-15T00:00:00+05:30",
    source: "Unstop",
    summary: "Build or showcase an original project in AI, software development, data science, or another technology domain.",
    eligibility: "Undergraduate and postgraduate students",
    teamSize: "Individual participation",
  },
  {
    id: "unstop-1821473",
    title: "OpenVerse ’26",
    organization: "CampusCode",
    location: "Online · India",
    url: "https://unstop.com/hackathons/openverse-26-campus-code-1821473",
    deadline: "2026-12-24T23:59:00+05:30",
    source: "Unstop",
    summary: "An open-innovation hackathon with idea, prototype, and demo rounds on the CampusCode portal.",
    eligibility: "Undergraduate and postgraduate students across disciplines",
    teamSize: "1–4 participants",
    prize: "₹5,000 first prize",
  },
  {
    id: "qnx-global-2026",
    title: "QNX Global Hackathon",
    organization: "QNX",
    location: "Online",
    url: "https://qnx.devpost.com/",
    deadline: "2026-12-15T19:00:00Z",
  },
  {
    id: "codegeist-2026",
    title: "Codegeist 2026",
    organization: "Atlassian",
    location: "Online",
    url: "https://codegeist2026.devpost.com/",
    deadline: "2026-12-22T20:00:00Z",
  },
  {
    id: "hack-canada-2027",
    title: "Hack Canada 2027",
    organization: "Hack Canada",
    location: "Toronto, Canada",
    url: "https://app.hackcanada.org/",
    deadline: "2026-12-31",
  },
  {
    id: "techacks-5",
    title: "TecHacks 5.0",
    organization: "Chitkara University",
    location: "Rajpura, India",
    url: "https://techacks05.devfolio.co/",
    deadline: "2027-01-10",
  },
];

const listedRoles: (Opportunity & { deadline: string })[] = [
  {
    id: "unstop-1843388",
    title: "MERN Stack Developer",
    organization: "Training Basket",
    location: "Noida, India",
    url: "https://unstop.com/jobs/mern-stack-developer-training-basket-1843388",
    deadline: "2026-12-18T00:00:00+05:30",
    source: "Unstop",
    employmentType: "job",
    summary: "Develop and maintain web applications and troubleshoot bugs with the engineering team.",
  },
  {
    id: "unstop-1858549",
    title: "DevOps Internship",
    organization: "GigsForMe",
    location: "Location unspecified",
    url: "https://unstop.com/internships/devops-internship-gigsforme-1858549",
    deadline: "2026-12-26T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    summary: "Automate deployments and help maintain cloud infrastructure for a freelance marketplace.",
  },
  {
    id: "unstop-1844905",
    title: "CRM/ERP Support Internship",
    organization: "Buildesk",
    location: "Mumbai, India",
    url: "https://unstop.com/internships/crmerp-support-internship-buildesk-1844905",
    deadline: "2026-12-19T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    summary: "Help users with business software, check records for accuracy, and document support requests.",
  },
  {
    id: "unstop-1845031",
    title: "Sales Marketing Executive",
    organization: "Unbox Studio",
    location: "Greater Noida, India",
    url: "https://unstop.com/jobs/sales-marketing-executive-unbox-studio-1845031",
    deadline: "2026-12-19T00:00:00+05:30",
    source: "Unstop",
    employmentType: "job",
    summary: "Part-time entry-level role covering customer outreach, lead follow-up, and marketing support.",
  },
  {
    id: "unstop-1816035",
    title: "Data Analyst Internship",
    organization: "Zenotalent",
    location: "Remote",
    url: "https://unstop.com/internships/data-analyst-internship-zenotalent-1816035",
    deadline: "2026-12-17T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    summary: "Six-month internship focused on preparing datasets, analyzing trends, and building reports.",
  },
];

export function getOpenUnstopRoles() {
  const now = Date.now();
  return listedRoles.filter(({ deadline }) => Date.parse(deadline) > now);
}

export function getOpenHackathons() {
  const now = Date.now();
  const closingTime = (deadline: string) => Date.parse(
    deadline.length === 10 ? deadline + "T23:59:59Z" : deadline,
  );
  return hackathons
    .filter(({ deadline }) => closingTime(deadline) > now)
    .sort((a, b) => closingTime(a.deadline) - closingTime(b.deadline));
}
