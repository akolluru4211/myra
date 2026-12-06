export const courseRoadmaps = {
  dsa: [
    ["Foundations", "Complexity, arrays, strings, hashing", "Compare one pass with nested loops. A hash set tracks membership when the input need not stay sorted."],
    ["Core data structures", "Stacks, queues, sorting, binary search, trees and heaps", "Use a stack for the most recent unmatched bracket, a queue for level-order traversal, and a heap for repeated access to the smallest item."],
    ["Advanced problem solving", "Graph traversal, shortest paths, greedy methods, dynamic programming", "Use breadth-first search for fewest hops in unweighted graphs. For dynamic programming, write the state, recurrence and base cases before coding."],
  ],
  aptitude: [
    ["Foundations", "Fractions, percentages, ratios and averages", "Convert percentage changes to multipliers. A 20% discount followed by 10% leaves 0.8 × 0.9 = 72% of the original price."],
    ["Applied reasoning", "Work rates, speed, mixtures, data interpretation and logic", "Convert each worker to units per day before combining rates. Check whether a chart shows counts, rates, or percentages before comparing values."],
    ["Advanced practice", "Counting, conditional probability, Bayes and timed sets", "Define the sample space first. Without replacement, both the number of favorable outcomes and the total can change after the first draw."],
  ],
  sql: [
    ["Foundations", "Tables, keys, SELECT, filtering, NULL and aggregates", "Use IS NULL for missing values. COUNT(*) counts rows, while COUNT(column) skips NULL in that column."],
    ["Relational queries", "Joins, GROUP BY, HAVING, subqueries and CTEs", "A LEFT JOIN preserves unmatched left rows. A WHERE filter on the right table can remove those rows, so decide whether it belongs in ON."],
    ["Advanced SQL", "Window functions, indexes, EXPLAIN, transactions and isolation", "Window functions retain individual rows. Use EXPLAIN to inspect a plan, and use transactions to commit related changes together."],
  ],
} as const;

export const courseReferences = {
  dsa: "MIT OpenCourseWare, 6.006 Introduction to Algorithms — https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/pages/syllabus/",
  aptitude: "OpenStax, Introductory Statistics — https://openstax.org/books/introductory-statistics/pages/preface",
  sql: "PostgreSQL documentation, Tutorial — https://www.postgresql.org/docs/current/tutorial.html",
} as const;
