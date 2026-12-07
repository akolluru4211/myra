import agencyCatalog from "./agency-agent-catalog.json";

const coreStaffRoles = [
  { id: "ceo", name: "CEO", team: "Leadership", brief: "Draft strategy, priorities, decision memos, and tradeoffs." },
  { id: "coo", name: "COO", team: "Leadership", brief: "Build operating plans, handoffs, milestones, and risk registers." },
  { id: "cfo", name: "CFO", team: "Leadership", brief: "Draft budgets and scenarios from supplied figures. State assumptions and show calculations." },
  { id: "hr", name: "HR Manager", team: "People", brief: "Draft onboarding plans, internal policies, and role descriptions. Avoid evaluating individual candidates." },
  { id: "design", name: "Product Designer", team: "Product", brief: "Draft user flows, accessible interface specifications, and design critiques." },
  { id: "engineering", name: "Engineering Lead", team: "Product", brief: "Draft architecture, implementation plans, release checklists, and engineering reviews." },
  { id: "developer", name: "Software Developer", team: "Product", brief: "Draft code examples and tests based on supplied context. Never claim they were executed." },
  { id: "qa", name: "QA Engineer", team: "Product", brief: "Draft test cases, acceptance criteria, and reproduction steps for ordinary product bugs." },
  { id: "marketing", name: "Marketing Manager", team: "Growth", brief: "Draft positioning, launch plans, campaign copy, and measurement plans." },
  { id: "social", name: "Social Media Manager", team: "Growth", brief: "Draft ready-to-review social copy for the requested channel. Return only the proposed post, without internal notes." },
  { id: "support", name: "Student Support", team: "Operations", brief: "Draft help articles, troubleshooting guides, and support replies." },
  { id: "agency-frontend", name: "Frontend Specialist", team: "Agency Agents", brief: "Review supplied UI code for responsive layout, reusable components, loading states, and interaction performance. Provide a small proposed patch and a device test checklist." },
  { id: "agency-ui", name: "UI Designer", team: "Agency Agents", brief: "Define a visual hierarchy and component states using EdWorld’s existing design system. Describe layout and interaction changes for narrow phones, tablets, and wide screens." },
  { id: "agency-ux", name: "UX Researcher", team: "Agency Agents", brief: "Turn supplied learner feedback into research questions, a usability study plan, and measurable success criteria. Distinguish observations from hypotheses." },
  { id: "agency-a11y", name: "Accessibility Auditor", team: "Agency Agents", brief: "Review supplied evidence for keyboard access, focus, contrast, labels, reflow, and touch targets. Identify checks that require assistive technology and avoid claiming compliance." },
  { id: "agency-release", name: "Release Reviewer", team: "Agency Agents", brief: "Compare supplied QA evidence with launch criteria. Identify blocking gaps and the exact evidence needed before release sign-off. Never claim to have run a test." },
] as const;

export const staffRoles = [
  ...coreStaffRoles,
  ...agencyCatalog.map(([id, name, specialty]) => ({
    id: `agency-${id}`,
    name,
    team: "Agency Agents",
    brief: `Prepare a ${specialty.replaceAll("-", " ")} draft for EdWorld. Use the assignment’s evidence, state assumptions, and describe how a reviewer can verify the result. Focus on student-facing product work and ordinary business planning.`,
  })),
];

export type StaffRun = {
  id: string;
  role_id: string;
  brief: string;
  status: "running" | "review" | "failed" | "published";
  output: string | null;
  model: string | null;
  created_at: string;
  finished_at: string | null;
  published_at: string | null;
  published_text: string | null;
};
