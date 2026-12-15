import chapters from "./chapter-guides.json";

type Chapter = {title: string; diagram: string[]; steps: Partial<Record<string,string>>};

export function chapterFor(subject: string, title: string): Chapter | undefined {
  if (!Object.hasOwn(chapters, subject)) return;
  return chapters[subject as keyof typeof chapters].find(row => row.title === title);
}
