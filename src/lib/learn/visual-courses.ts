export const visualCourses = {
  systems: { title: "Full-Stack Systems", summary: "Trace a webhook from delivery through durable processing.", steps: [
    ["Receive", "A payment provider sends event evt_42. Verify the signature before accepting it."],
    ["Record", "Store evt_42 with a unique event ID and queue the work in the same transaction."],
    ["Process", "Apply the update once. If the provider retries evt_42, recognize the stored ID and skip the duplicate."]
  ], question: "Which value prevents a retry from applying the same update twice?", answer: "The original event ID, enforced by a unique constraint." },
  signals: { title: "ECE Signals & Systems", summary: "See how a moving-average filter smooths a signal.", steps: [
    ["Sample", "Start with three consecutive measurements: 2, 8, and 2."],
    ["Average", "For the middle sample, compute (2 + 8 + 2) ÷ 3 = 4."],
    ["Compare", "The spike drops from 8 to 4. Smoothing also reduces short changes that may carry useful information."]
  ], question: "What will the same filter output for three readings of 6?", answer: "6. A moving average preserves a constant signal." },
  discrete: { title: "Discrete Mathematics", summary: "Model routes as a graph and find the shortest path in hops.", steps: [
    ["Draw", "Connect A to B and C. Connect B to D and D to E. Connect C directly to E."],
    ["Explore", "Breadth-first search visits B and C one hop from A, then D and E two hops from A."],
    ["Read the path", "Following E’s predecessors gives A → C → E, two hops."]
  ], question: "Why does this guarantee the fewest hops?", answer: "Breadth-first search checks all routes at the current distance before exploring a longer distance." },
  robotics: { title: "Embedded Robotics & IoT", summary: "Follow a sensor reading through a simple motor controller.", steps: [
    ["Sense", "A distance sensor reports an obstacle 15 cm ahead."],
    ["Decide", "The controller compares 15 cm to its 20 cm stopping threshold."],
    ["Act", "The controller stops the motor and keeps sampling so it can react to the next reading."]
  ], question: "Why might separate stop and restart thresholds help?", answer: "They reduce rapid on-off switching when readings fluctuate near the threshold." },
  communication: { title: "Spoken English & Debate", summary: "Build an argument in three parts.", steps: [
    ["Claim", "The library should open later during exam week."],
    ["Evidence", "Gather real occupancy counts and student requests before citing demand."],
    ["Reasoning", "Explain how adding one evening hour would address the measured demand, then acknowledge staffing costs."]
  ], question: "Which step connects the facts to the recommendation?", answer: "Reasoning explains why the evidence supports the claim." },
  placement: { title: "Placement & Résumé Skills", summary: "Turn a project into evidence an interviewer can check.", steps: [
    ["Identify the task", "Pick one contribution, such as building a search feature."],
    ["Describe your work", "Explain what you built and how you tested it in a short résumé bullet."],
    ["Show evidence", "Link to a demo or explain the test results. Include metrics only when you measured them."]
  ], question: "What should you include if you have no performance metrics?", answer: "Describe the feature and the tests you ran, using details you can explain in an interview." }
} as const;

export const lessonVisuals: Record<string, readonly [string, string, string]> = {
  "dsa-b1": ["4 items → 4 checks in one scan", "4 × 4 → 16 checks in a nested scan", "Double N → roughly 2× linear work or 4× quadratic work"],
  "dsa-b2": ["Target 9, see 2 → need 7", "Store 2, then see 7 → need 2", "2 is already seen → return the pair"],
  "dsa-i1": ["Read ( then [ → stack: (, [", "Read ] → pop [", "Read ) → pop ( → empty stack"],
  "dsa-i2": ["[1, 3, 5, 6], target 2", "Midpoint 3 ≥ 2 → keep the left half", "1 < 2 → insertion index 1"],
  "dsa-a1": ["Step 0 and step 1 each have one way", "Step 2 has 1 + 1 = 2 ways", "Step 3 has 2 + 1 = 3 ways"],
  "apt-b1": ["Start at ₹100", "20% off → ₹80", "10% off ₹80 → ₹72, a 28% total discount"],
  "apt-i1": ["Total work: LCM(12, 18) = 36 units", "A does 3 units/day and B does 2", "Together: 36 ÷ 5 = 7.2 days"],
  "apt-a1": ["First ace: 4 of 52", "Second ace given the first: 3 of 51", "Multiply: 4/52 × 3/51 = 1/221"],
  "sql-b1": ["Start with all interns", "Keep department = 'Eng' and GPA ≥ 8", "Rows with unknown GPA do not pass WHERE"],
  "sql-i1": ["Group internship postings by company", "Keep company groups with COUNT(*) ≥ 2", "Return AVG(stipend) for each of those groups"],
  "sql-a1": ["Split rows by department", "Rank stipends high to low, giving ties the same rank", "Keep dense ranks 1 and 2 in each department"]
};
