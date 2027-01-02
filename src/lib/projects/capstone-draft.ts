import type { ProblemStatement } from "./problem-statements-data";

export function buildCapstoneDraft(title: string, problem: string, brief?: ProblemStatement) {
  return {
    problemStatement: problem || `Investigate the need for ${title} and define the target users and constraints.`,
    objectives: brief?.deliverables.join("\n") || `Define a measurable goal for ${title}. Build one working prototype and evaluate it against that goal.`,
    architectureNotes: brief?.starterArchitecture || `Design the inputs, main workflow, and outputs for ${title}.`,
    implementationDetails: `Implementation plan for ${title}:\n1. Document requirements.\n2. Build and demonstrate the core workflow.\n3. Test the prototype and record observations.`,
    futureImprovements: brief?.scalingChallenge || ""
  };
}
