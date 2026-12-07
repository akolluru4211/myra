import { EDLEARN_COURSES } from "@/lib/learn/edlearn-courses";
import { lessonVisuals, visualCourses } from "@/lib/learn/visual-courses";

const common = new Set("with help learn what this that topic about explain show course work how can the and for from does which where give tell using use want know practice example example examples".split(" "));
const words = (value: string) => new Set((value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g) ?? [])
  .filter((word) => word.length >= 3 && !common.has(word)));

const aliases: Record<string, string> = {
  "dsa-b1": "big-o runtime time space growth complexity nested loops quadratic",
  "dsa-b2": "two sum dictionary complement hashing lookup",
  "dsa-i1": "brackets parentheses lifo push pop",
  "dsa-i2": "lower bound midpoint insertion index bisect",
  "dsa-a1": "fibonacci climbing stairs recurrence dp dynamic programming memo",
  "apt-b1": "discount markup percent weighted average",
  "apt-i1": "pipes cistern work rate lcm combined",
  "apt-a1": "bayes conditional probability cards without replacement",
  "sql-b1": "select where filter null unknown",
  "sql-i1": "join group by having aggregation average count",
  "sql-a1": "window dense rank row number partition top",
  systems: "webhooks retry idempotency distributed queues",
  signals: "signal smoothing moving-average filter sample spike",
  discrete: "bfs breadth first graph hops shortest path",
  robotics: "sensor motor controller microcontroller threshold hysteresis",
  communication: "debate claim evidence reasoning argument",
  placement: "resume cv ats placement interview project metrics",
  ml: "ml precision recall confusion matrix overfitting train validation test",
  vlsi: "ece electronics setup hold register clock timing propagation digital logic",
  networking: "dns tcp tls http https 404 browser network",
  git: "git github pull request git push branch merge commit",
  statistics: "mean median outliers average statistics data analysis",
};

const items = [
  ...Object.values(EDLEARN_COURSES).flatMap((course) => course.modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      title: lesson.title,
      path: `/learn/${course.slug}/${lesson.id}`,
      titleWords: words(`${course.slug} ${lesson.title}`),
      aliasWords: words(aliases[lesson.id] ?? ""),
      body: [lesson.explanation.slice(0, 450), lesson.workedExample.description.slice(0, 180),
        ...(lessonVisuals[lesson.id] ?? [])].join(" "),
    }))
  )),
  ...Object.entries(visualCourses).map(([slug, course]) => ({
    title: course.title,
    path: `/learn/visual/${slug}`,
    titleWords: words(course.title),
    aliasWords: words(aliases[slug] ?? ""),
    body: [course.summary, ...course.steps.map(([title, explanation]) => `${title}: ${explanation}`),
      `Self-check: ${course.question} ${course.answer}`].join(" "),
  })),
];

export function getEdLearnContext(query: string): string {
  const terms = Array.from(words(query.slice(0, 2000)));
  const ranked = items.map((item) => {
    const score = terms.reduce((total, term) =>
      total + (item.titleWords.has(term) ? 3 : item.aliasWords.has(term) ? 2 : 0), 0);
    return { item, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  if (!ranked.length) return "";
  const matches = ranked.filter(({ score }) => score >= Math.max(2, ranked[0].score / 2)).slice(0, 3);

  return [
    "Related EdLearn course material. Cite a matching lesson with its relative link. Answer the question directly, then offer a worked example or a hint if helpful. For a detail outside the material, distinguish standard background concepts from EdWorld-specific details. Say when a fact cannot be confirmed and do not invent a course, answer key, or student result.",
    ...matches.map(({ item }) => `${item.title} (${item.path}): ${item.body}`),
  ].join("\n");
}
