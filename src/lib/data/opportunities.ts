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

// Organizer listings verified on 28 December 2026 (Asia/Kolkata).
// ASIA Hackathon is omitted while its registration deadlines conflict.
const hackathons: (Opportunity & { deadline: string })[] = [
  {
    id: "versehack-buildverse-1845342",
    title: "VerseHack 1.0 – Open Innovation Hackathon",
    organization: "BuildVerse Community",
    location: "Online",
    url: "https://unstop.com/hackathons/versehack-10-open-innovation-hackathon-buildverse-community-1845342",
    deadline: "2027-01-03T23:59:00+05:30",
    source: "Unstop",
    teamSize: "1–2",
    eligibility: "Students from all colleges and universities; inter-college teams allowed",
    summary: "Free entry. Submit up to eight slides by 3 January; online finals are 10 January. A separate Craftora registration is needed for eligible platform certificates and sponsored benefits.",
  },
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
    deadline: "2027-01-05T23:00:00+05:30",
    source: "Unstop",
    teamSize: "3–5",
    eligibility: "Engineering undergraduate and postgraduate students with college ID",
    summary: "48-hour event on 22–24 January. Organizer states a ₹400 registration fee and requires a separate RSVP.",
  },
  {
    id: "loop-20-bvcoe",
    title: "LOOP 2.0 National Level Hackathon",
    organization: "Bharati Vidyapeeth College of Engineering, Navi Mumbai",
    location: "Online qualifiers · Navi Mumbai final",
    url: "https://unstop.com/hackathons/loop-20-national-level-hackathon-bharati-vidyapeeth-college-of-engineering-bvcoe-navi-mumbai-1856859",
    deadline: "2027-01-15T23:59:00+05:30",
    source: "Unstop",
    teamSize: "3–5",
    eligibility: "Undergraduate and postgraduate students",
    summary: "Free registration; shortlisted finale teams pay ₹1,199 per team. Idea decks are due 25 January.",
  },
  {
    id: "acm-codenite-2027",
    title: "ACM CodeNite 2027",
    organization: "Madhav Institute of Technology and Science, Gwalior",
    location: "Online qualifiers · Gwalior final",
    url: "https://unstop.com/hackathons/acm-codenite-2027-madhav-institute-of-technology-and-science-mits-gwalior-1859645",
    deadline: "2027-01-03T00:00:00+05:30",
    source: "Unstop",
    teamSize: "3–4",
    eligibility: "Undergraduate and postgraduate students in India",
    summary: "Registration closes at the start of 3 January IST; the PPT round closes that evening. Shortlisted teams attend the 17 January finale.",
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
    organization: "Department of Industrial Mathematics, SIMATS Engineering",
    location: "Online qualifiers · Chennai final",
    url: "https://hacknovax27.tech/register",
    deadline: "2027-01-24T23:59:00+05:30",
    source: "Unstop",
    teamSize: "1–3",
    eligibility: "College students in India",
    summary: "₹100 preliminary fee per participant. Register individually, then form a team; pitch decks are due 30 January and finals are 12–13 February.",
  },
  {
    id: "cloudathon-thiran-2027-1858130",
    title: "Cloudathon 2027",
    organization: "Sri Eshwar College of Engineering",
    location: "Online qualifiers · Coimbatore final",
    url: "https://cloudathon-thiran.vercel.app/register",
    deadline: "2027-01-08T23:59:00+05:30",
    source: "Unstop",
    teamSize: "5–6",
    eligibility: "Engineering undergraduate and postgraduate students in India",
    summary: "Build a cloud solution aligned with a UN Sustainable Development Goal. A pitch deck and an individual ticket for each member are required; finals are 28 January.",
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

// Public listings checked against organizer postings on 28 December 2026 (Asia/Kolkata).
// Employer feeds remain the primary source for continuously updated openings.
const curatedCareers: (Opportunity & { deadline: string })[] = [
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
