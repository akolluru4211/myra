export function readProjectPracticeContext(context: string) {
  const title = context.match(/^Project interview practice:[ \t]*([^\r\n]+)/i)?.[1].trim().slice(0, 160);
  if (!title) return null;
  const contribution = context.match(/^My contribution:[ \t]*([^\r\n]+)/im)?.[1].trim().slice(0, 240);
  return { title, contribution };
}

const projectQuestions = [
  ["What did you build, who was it for, and which part did you personally own?", "Project ownership"],
  ["Describe the hardest decision you made on the project. What alternatives did you consider?", "Trade-offs"],
  ["How did you test your contribution, and what evidence shows it worked?", "Verification"],
  ["What would you change in a second version, and why?", "Reflection"],
];
const generalQuestions = [
  ["Tell me about a problem you solved that is relevant to this role. What did you personally do?", "Relevant experience"],
  ["Describe a time you received difficult feedback. What did you change afterward?", "Responding to feedback"],
  ["Walk me through how you would investigate a recurring problem with incomplete information.", "Problem solving"],
  ["How would you explain a technical decision to someone unfamiliar with the subject?", "Communication"],
];
const designQuestions = [
  ["Design a campus event sign-up service. What constraints would you clarify before choosing an architecture?", "Requirements"],
  ["How would you handle concurrent registrations when an event has limited seats?", "Consistency"],
  ["How would you detect and recover from failed registration notifications?", "Reliability"],
];
export const PRACTICE_MODEL = "curated-practice";

const codingExercises = [
  { title: "First repeated value", description: "Return the first integer that repeats as you scan an array from left to right. Return null if none repeat.", examples: [{ input: "[3,1,4,3,1]", output: "3" }] },
  { title: "Balanced brackets", description: "Return whether each opening bracket has a closing bracket of the same type in the correct order.", examples: [{ input: "{[()]}", output: "true" }] },
];

export function getPracticeQuestion(category: string, context: string, previous: string[], mode?: string) {
  if (mode === "coding" || /coding interview/i.test(category)) {
    const exercise = codingExercises.find(({ description }) => !previous.includes(description));
    return exercise ? {
      questionText: exercise.description,
      focusArea: exercise.title,
      questionType: "coding",
      difficultyLevel: 0,
      keyPoints: [],
      codingPrompt: { ...exercise, starterCode: {} },
    } : null;
  }
  const project = readProjectPracticeContext(context);
  const isDesign = /system design/i.test(category);
  const candidates = project ? projectQuestions.map(([question, focusArea]) => {
    const subject = project.contribution
      ? `For “${project.title}”, you recorded this contribution: “${project.contribution}”.`
      : `For “${project.title}”.`;
    return [`${subject} ${question}`, focusArea];
  }) : isDesign ? [...designQuestions, ...generalQuestions] : generalQuestions;
  const next = candidates.find(([text]) => !previous.includes(text));
  if (!next) return null;
  const [questionText, focusArea] = next;
  return {
    questionText,
    focusArea,
    questionType: project ? "project_deep_dive" : isDesign ? "system_design" : "behavioral",
    difficultyLevel: 0,
    keyPoints: [],
  };
}
