export type OpportunityCategory = "hackathons" | "internships" | "jobs";

export interface Opportunity {
  id: string;
  title: string;
  organization: string;
  location: string;
  url: string;
  deadline?: string;
  source?: "Greenhouse" | "Ashby" | "Unstop";
  employmentType?: "internship" | "job";
  summary?: string;
  eligibility?: string;
  teamSize?: string;
  prize?: string;
}

const hackathons: (Opportunity & { deadline: string })[] = [
  {
    id: "hirext-dsa-dangal-1874279",
    title: "HireXt DSA Dangal",
    organization: "HireXt Intelligence Private Limited",
    location: "Online",
    url: "https://unstop.com/hackathons/hirext-dsa-dangal-24-hour-dsa-hackathon-2027-hirext-intelligence-private-limited-1874279",
    deadline: "2027-01-28T23:59:00+05:30",
    source: "Unstop",
    teamSize: "Individual",
    eligibility: "Technical students and graduates who have completed 12th",
    summary: "Free 24-hour DSA challenge on 30 January. A separate HireXt account is required.",
  },
  {
    id: "kairos-sathyabama-1832179",
    title: "Kairos 2027",
    organization: "Sathyabama Institute of Science and Technology",
    location: "Chennai · On-site",
    url: "https://unstop.com/hackathons/kairos-2027-kairos-2027-sathyabama-institute-of-science-and-technology-chennai-tamil-nadu-1832179",
    deadline: "2026-12-28T23:00:00+05:30",
    source: "Unstop",
    teamSize: "3–6",
    eligibility: "Engineering undergraduate and postgraduate students with college ID",
    summary: "48-hour event on 22–24 January. Organizer states a ₹400 registration fee and requires a separate RSVP.",
  },
  {
    id: "openverse-campus-code-1821473",
    title: "OpenVerse ’26",
    organization: "CampusCode",
    location: "Online",
    url: "https://unstop.com/hackathons/openverse-26-campus-code-1821473",
    deadline: "2026-12-24",
    source: "Unstop",
    teamSize: "1–4",
    eligibility: "Solo and inter-college teams allowed",
    summary: "Free open-innovation hackathon. Shortlisted teams submit a prototype and demo.",
  },
  {
    id: "codesolstice-nsut-1866438",
    title: "The CodeSolstice",
    organization: "Netaji Subhas University of Technology",
    location: "Online",
    url: "https://unstop.com/hackathons/the-codesolstice-netaji-subhas-university-of-technology-nsut-delhi-1866438",
    deadline: "2026-12-20T23:59:00+05:30",
    source: "Unstop",
    teamSize: "2–4",
    eligibility: "College students across years and colleges",
    summary: "Free online event with an idea presentation and build sprint.",
  },
  {
    id: "loop-20-bvcoe",
    title: "LOOP 2.0 National Level Hackathon",
    organization: "Bharati Vidyapeeth College of Engineering, Navi Mumbai",
    location: "See listing for venue",
    url: "https://unstop.com/hackathons/loop-20-national-level-hackathon-bharati-vidyapeeth-college-of-engineering-bvcoe-navi-mumbai-1856859",
    deadline: "2027-01-15T23:59:00+05:30",
    source: "Unstop",
    teamSize: "3–5",
    eligibility: "Undergraduate and postgraduate students",
  },
  {
    id: "acm-codenite-2027",
    title: "ACM CodeNite 2027",
    organization: "Madhav Institute of Technology and Science, Gwalior",
    location: "India",
    url: "https://unstop.com/hackathons/acm-codenite-2027-madhav-institute-of-technology-and-science-mits-gwalior-1859645",
    deadline: "2027-01-03T23:59:00+05:30",
    source: "Unstop",
    teamSize: "3–4",
    eligibility: "Undergraduate and postgraduate students in India",
  },
  {
    id: "central-india-hackathon-40",
    title: "Central India Hackathon 4.0",
    organization: "Suryodaya College of Engineering & Technology, Nagpur",
    location: "Online qualifiers · Nagpur final",
    url: "https://unstop.com/hackathons/central-india-hackathon-40-suryodaya-college-of-engineering-technology-nagpur-1788753",
    deadline: "2026-12-20",
    source: "Unstop",
    teamSize: "4",
    eligibility: "See listing for eligibility",
    summary: "Initial registration is free. A fee applies to shortlisted teams at the offline final.",
  },
  {
    id: "defy27-vit-chennai",
    title: "Defy’27",
    organization: "Vellore Institute of Technology, Chennai",
    location: "Online qualifiers · Chennai final",
    url: "https://unstop.com/hackathons/defy27-vellore-institute-of-technology-vit-chennai-1806122",
    deadline: "2026-12-24T23:59:00+05:30",
    source: "Unstop",
    teamSize: "4–6",
    eligibility: "Undergraduate and postgraduate students",
  },
  {
    id: "asia-hackathon-2027",
    title: "ASIA Hackathon 2027",
    organization: "DevHarbour",
    location: "Online",
    url: "https://unstop.com/hackathons/asia-hackathon-2027-devharbour-1859609",
    deadline: "2027-01-03T00:00:00+05:30",
    source: "Unstop",
    teamSize: "Individual",
    eligibility: "Students, developers and technology enthusiasts",
  },
  {
    id: "singularity-kmv",
    title: "Singularity",
    organization: "Keshav Mahavidyalaya, University of Delhi",
    location: "Online qualifiers · Delhi final",
    url: "https://unstop.com/hackathons/singularity-keshav-mahavidyalaya-kmv-university-of-delhi-du-delhi-1786997",
    deadline: "2027-01-09T23:59:00+05:30",
    source: "Unstop",
    teamSize: "3–5",
    eligibility: "Students from the same college",
  },
  {
    id: "hacknovax27",
    title: "HackNovax’27",
    organization: "Saveetha School of Engineering",
    location: "Online qualifiers · Chennai final",
    url: "https://hacknovax27.tech/register",
    deadline: "2027-01-24T23:59:00+05:30",
    source: "Unstop",
    teamSize: "1–3",
    eligibility: "College students in India",
  },
];

export function getOpenHackathons() {
  const now = Date.now();
  const closingTime = (deadline: string) => Date.parse(
    deadline.length === 10 ? deadline + "T23:59:59+05:30" : deadline,
  );
  return hackathons
    .filter(({ deadline }) => closingTime(deadline) > now)
    .sort((a, b) => closingTime(a.deadline) - closingTime(b.deadline));
}

// Public listings checked against organizer postings on 20 December 2026.
// Employer feeds remain the primary source for continuously updated openings.
const curatedCareers: (Opportunity & { deadline: string })[] = [
  {
    id: "unstop-codevx-business-development-1856824",
    title: "Business Development Internship",
    organization: "Codevx",
    location: "Remote · Part-time",
    url: "https://unstop.com/internships/business-development-internship-codevx-1856824",
    deadline: "2026-12-25T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    eligibility: "Students and freshers interested in business development",
    summary: "Research prospects, support outreach and coordinate sales follow-ups.",
  },
  {
    id: "unstop-fortune-analytics-ml-1870932",
    title: "Machine Learning Engineer Internship",
    organization: "Fortune Analytics",
    location: "Remote / hybrid / on-site",
    url: "https://unstop.com/internships/machine-learning-engineer-internship-fortune-analytics-1870932",
    deadline: "2026-12-31T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    eligibility: "Students or recent graduates in CS, AI, data science or related fields",
    summary: "Three to six months of ML engineering. The listing describes a performance-based or competitive stipend.",
  },
  {
    id: "unstop-amarrthatech-fullstack-1869972",
    title: "Full Stack Development Internship",
    organization: "Amarrthatech Pvt. Ltd.",
    location: "Remote",
    url: "https://unstop.com/internships/full-stack-development-internship-amarrthatech-pvt-ltd-1869972",
    deadline: "2026-12-31T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    eligibility: "Students or recent graduates with web development fundamentals",
    summary: "Six months; the listing states ₹12,000 per month.",
  },
  {
    id: "unstop-luxecurio-strategy-1856632",
    title: "Commercial Strategy & Research Internship",
    organization: "LuxeCurio Private Limited",
    location: "Remote · India",
    url: "https://unstop.com/internships/commercial-strategy-research-internship-luxecurio-private-limited-1856632",
    deadline: "2026-12-25T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    eligibility: "MBA or PGDM students and recent graduates",
    summary: "The listing states a ₹7,500 monthly stipend.",
  },
  {
    id: "unstop-airasilicon-verification-1866847",
    title: "Silicon Verification Engineer",
    organization: "AiraSilicon",
    location: "Hyderabad · On-site",
    url: "https://unstop.com/jobs/silicon-verification-engineer-airasilicon-1866847",
    deadline: "2026-12-30T00:00:00+05:30",
    source: "Unstop",
    employmentType: "job",
    eligibility: "Fresh graduates with digital logic fundamentals",
    summary: "Full-time silicon verification role; SystemVerilog knowledge is relevant.",
  },
  {
    id: "unstop-pulse-grid-software-intern-1869000",
    title: "Software Developer Internship",
    organization: "Pulse-Grid",
    location: "Remote",
    url: "https://unstop.com/internships/software-developer-internship-pulse-grid-1869000",
    deadline: "2026-12-31T00:00:00+05:30",
    source: "Unstop",
    employmentType: "internship",
    eligibility: "Students or recent graduates with JavaScript and basic SQL",
    summary: "Six-month unpaid internship; see the listing for full terms.",
  },
  {
    id: "unstop-polycab-pgt-sales-1755458",
    title: "Polycab Hiring Challenge – PGT 2027",
    organization: "Polycab",
    location: "India",
    url: "https://unstop.com/jobs/crp-campus-hiring-pgt-sales-2027-aarambh-polycab-1755458",
    deadline: "2026-12-31T23:59:00+05:30",
    source: "Unstop",
    employmentType: "job",
    eligibility: "2027 MBA students in marketing or sales with the specified engineering background",
  },
];

export function getOpenCuratedCareers(now = Date.now()) {
  return curatedCareers.filter(item => Date.parse(item.deadline) > now);
}
