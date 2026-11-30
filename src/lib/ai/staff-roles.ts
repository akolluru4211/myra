export const staffRoles = [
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
] as const;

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
