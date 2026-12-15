import type { visualCourses } from "./visual-courses";

export type StudyUnit = readonly [title: string, topics: readonly string[], practice: string];

export const courseRoadmaps = {
  python: [
    [
      "First program",
      [
        "Values and types",
        "Variables",
        "Conditions"
      ],
      "Set a target of 20 minutes. Check 19, 20 and 21."
    ],
    [
      "Study tracker",
      [
        "Lists",
        "Loops",
        "Functions"
      ],
      "Write a function that counts days with at least 20 minutes of study."
    ],
    [
      "Working with records",
      [
        "Dictionaries",
        "Validation",
        "Exceptions",
        "Tests"
      ],
      "Import a week of study times. Handle a blank day and reject negative minutes."
    ]
  ],
  web: [
    [
      "Page structure",
      [
        "Document structure",
        "Links",
        "Forms"
      ],
      "Create a search form with a visible label and a link to the results."
    ],
    [
      "Accessible layouts",
      [
        "Semantic HTML",
        "CSS Grid",
        "Keyboard navigation"
      ],
      "Build a lesson list and test it at 320px and 768px."
    ],
    [
      "Responsive design",
      [
        "Box model",
        "Flexible sizing",
        "Media queries",
        "Focus states"
      ],
      "Resize a lesson page to 320px and navigate the complete page by keyboard."
    ]
  ],
  dsa: [
    ["Foundations", ["Input size and Big-O", "Arrays and strings", "Linear scans", "Hash sets and maps"], "Count comparisons in a nested pair search, then implement the same search with a set."],
    ["Linear structures and search", ["Linked lists", "Stacks and queues", "Two pointers", "Sliding windows", "Binary search", "Stable sorting"], "Find the first index of a repeated value in a sorted array, including an empty-input test."],
    ["Trees and graphs", ["Tree traversals", "Heaps", "Breadth-first and depth-first search", "Topological sorting", "Shortest paths"], "Use breadth-first search to find the fewest transfers in a transit graph."],
    ["Algorithm design", ["Recursion", "Backtracking", "Greedy methods", "Memoization", "Tabulation", "Complexity trade-offs"], "Write the recurrence and base cases for an event scheduler before implementing it."],
  ],
  aptitude: [
    ["Number skills", ["Fractions and decimals", "Percent change", "Ratios and proportions", "Averages", "Divisibility"], "Find the effective discount after two successive markdowns."],
    ["Quantitative applications", ["Profit and loss", "Simple and compound interest", "Mixtures", "Work rates", "Relative speed"], "Express two workers' rates in units per day and calculate their combined completion time."],
    ["Data and logic", ["Tables and charts", "Weighted comparisons", "Sequences", "Arrangements", "Syllogisms"], "Compare hiring rates across departments using the correct denominators."],
    ["Probability and placement practice", ["Counting techniques", "Independent events", "Conditional probability", "Bayes' rule", "Timed diagnostics"], "Compare two draws with and without replacement, then explain what changes."],
  ],
  sql: [
    ["Read and filter data", ["Tables and keys", "SELECT and aliases", "WHERE and ORDER BY", "NULL", "Data types"], "Filter an internship table and check how unknown GPAs affect the result."],
    ["Combine and summarize data", ["INNER and LEFT JOIN", "Join cardinality", "COUNT and AVG", "GROUP BY and HAVING", "Subqueries"], "Calculate average stipend per employer without counting applications as postings."],
    ["Write analytical queries", ["CTEs", "Window partitions", "Ranking and ties", "Running totals", "Date-based reporting"], "Return the two highest distinct stipends per department, including ties."],
    ["Run queries safely", ["Parameterized queries", "Indexes", "Reading EXPLAIN", "Transactions", "Isolation levels", "Constraints"], "Inspect a plan before and after adding an index, and explain the change."],
  ],
  systems: [
    ["Web foundations", ["Browser and server roles", "HTTP methods", "JSON", "Status codes", "Request validation"], "Trace an incoming webhook request from HTTP headers to a validated event."],
    ["Application design", ["APIs", "Data modeling", "Background jobs", "Retries", "Idempotency"], "Design a job handler that processes duplicate event deliveries only once."],
    ["Operating a service", ["Logs and metrics", "Timeouts", "Queues", "Failure recovery", "Deployment"], "Identify which metric would reveal a growing queue even when API responses stay fast."],
  ],
  signals: [
    ["Signal basics", ["Continuous and discrete signals", "Amplitude and frequency", "Sampling", "Aliasing"], "Sketch how the same sine wave appears at two different sampling rates."],
    ["Systems and filters", ["Linearity", "Time invariance", "Impulse response", "Convolution", "Moving averages"], "Compute a three-sample moving average by hand and compare it with the lab."],
    ["Frequency analysis", ["Fourier representation", "Frequency response", "Filter cutoff", "Noise and distortion"], "Explain why stronger smoothing can hide short changes you wanted to keep."],
  ],
  discrete: [
    ["Structures and proof", ["Sets and relations", "Logic", "Functions", "Contradiction", "Induction"], "Prove a simple sum formula by checking the base case and induction step."],
    ["Counting", ["Addition and multiplication rules", "Permutations", "Combinations", "Inclusion-exclusion"], "Count project teams where two eligibility groups overlap."],
    ["Graph models", ["Vertices and edges", "Paths and cycles", "Trees", "Connectivity", "Shortest paths"], "Draw a campus route graph and compute the fewest hops from one building to another."],
  ],
  robotics: [
    ["Embedded foundations", ["Microcontroller I/O", "Sensors and actuators", "Analog sampling", "PWM"], "Describe how a distance reading becomes a motor command."],
    ["Control and communication", ["Feedback loops", "Thresholds and hysteresis", "UART and I2C", "Telemetry"], "Add a dead band so a motor does not switch rapidly near a threshold."],
    ["Reliable devices", ["Calibration", "Timing budgets", "Safe failure states", "Power management", "Device testing"], "Specify the motor behavior when the sensor returns an invalid value."],
  ],
  communication: [
    ["Clear delivery", ["Audience", "Purpose", "Pacing", "Signposting", "Concise explanations"], "Record a one-minute explanation and remove one sentence that repeats the same idea."],
    ["Build an argument", ["Claims", "Evidence", "Reasoning", "Counterarguments", "Rebuttals"], "Write one claim, one supporting example, and a response to a fair objection."],
    ["Apply under pressure", ["Impromptu speaking", "Active listening", "Follow-up questions", "Peer feedback"], "Answer a follow-up question in two sentences and ask a peer which detail was unclear."],
  ],
  placement: [
    ["Find your evidence", ["Role requirements", "Projects and coursework", "Measurable results", "Portfolio basics"], "Choose one project and identify what you personally delivered."],
    ["Show your work", ["Résumé bullets", "Skills evidence", "STAR answers", "Technical project walkthroughs"], "Rewrite a task list as two bullets with actions and verifiable outcomes."],
    ["Prepare for interviews", ["Role-specific practice", "Behavioral questions", "Feedback", "Application tracking"], "Rehearse a project walkthrough and write down one question you could answer with more evidence."],
  ],
  ml: [
    ["Data and baselines", ["Features and labels", "Regression and classification", "Train and test splits", "Simple baselines"], "Choose a baseline and explain what improvement a model needs to justify extra complexity."],
    ["Train and evaluate", ["Preprocessing", "Cross-validation", "Overfitting", "Precision and recall", "Data leakage"], "Pick a metric for imbalanced data and describe the cost of each kind of error."],
    ["Use models responsibly", ["Error analysis", "Fairness checks", "Distribution drift", "Monitoring", "Reproducibility"], "Define a monitoring signal that would tell you the input data has changed."],
  ],
  vlsi: [
    ["Digital foundations", ["Binary and hexadecimal", "Boolean expressions", "Logic gates", "Truth tables"], "Build a truth table for a one-bit selector."],
    ["Clocked circuits", ["Registers", "Finite state machines", "Clock edges", "Setup and hold time"], "Trace a sequence of values across two clocked registers."],
    ["Design and verification", ["Hardware description languages", "Testbenches", "Synthesis", "Timing constraints", "Area and power trade-offs"], "Write test cases for reset, a normal transition, and a boundary timing case."],
  ],
  networking: [
    ["Internet foundations", ["IP addressing", "Routing", "DNS", "Ports", "TCP and UDP"], "Trace what happens between entering a hostname and opening a connection."],
    ["Application traffic", ["HTTP", "TLS", "Caching", "Proxies", "Connection reuse"], "Explain which part of a browser request TLS protects."],
    ["Troubleshoot a connection", ["Timeouts", "Latency", "Packet loss", "DNS failures", "Logs"], "Distinguish failed DNS resolution from a connection that receives no response."],
  ],
  git: [
    ["Local workflow", ["Working tree", "Staging", "Commits", "Diffs", "Branches"], "Make two independent changes and stage only the one that belongs in the first commit."],
    ["Collaborate", ["Remotes", "Fetch and pull", "Pull requests", "Merges", "Conflict resolution"], "Resolve a conflicting edit and explain which behavior your resolution preserves."],
    ["Recover and maintain", ["Revert", "Bisect", "History review", "Protected branches", "Clean commit history"], "Use a revert to undo a shared commit while keeping the original history."],
  ],
  statistics: [
    ["Summarize data", ["Data types", "Mean and median", "Quartiles", "Variance", "Outliers"], "Compare the mean and median before and after changing one extreme value."],
    ["Sample and estimate", ["Sampling bias", "Distributions", "Standard error", "Confidence intervals"], "Explain why a larger biased sample may still produce a misleading estimate."],
    ["Make comparisons", ["Hypothesis tests", "Effect sizes", "Correlation", "Confounding", "Experiment design"], "Propose an experiment that distinguishes a training effect from differences between groups."],
  ],
} satisfies Record<"dsa" | "aptitude" | "sql" | keyof typeof visualCourses, readonly StudyUnit[]>;

export function getCourseRoadmap(slug: string): readonly StudyUnit[] {
  return Object.hasOwn(courseRoadmaps, slug)
    ? courseRoadmaps[slug as keyof typeof courseRoadmaps]
    : [];
}

export const courseReferences: Partial<Record<string, string>> = {
  dsa: "MIT OpenCourseWare, 6.006 Introduction to Algorithms",
  aptitude: "OpenStax, Introductory Statistics",
  sql: "PostgreSQL documentation, Tutorial",
};

export function chapterPath(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
}
