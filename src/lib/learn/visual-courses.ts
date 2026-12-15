export const visualCourses = {
  python: { title: "Python fundamentals", summary: "Write a function to total study time and handle missing days.", steps: [
    ["Represent a week", "Store minutes in a list such as minutes = [20, 0, 35]. Each position represents a day. minutes[0] reads the first value. A zero records a day with no practice."],
    ["Accumulate", "Set total = 0 before the loop. Write for value in minutes: and indent total += value on the next line. After each pass the total is 20, 20 and 55. Resetting total inside the loop would erase the previous days."],
    ["Make it reusable", "Wrap the calculation in def study_time(minutes): and indent the body. Put return total after the loop, aligned with for. Check that study_time([]) returns 0 and study_time([5, 10]) returns 15. Compare with Python’s built-in sum(minutes)."]
  ], question: "What does study_time([15, 0, 25]) return?", answer: "40. Adding zero preserves the running total." },
  web: { title: "Responsive HTML and CSS", summary: "Build a course list that stays readable on a phone.", steps: [
    ["Structure", "Use a ul for the course list and one li for each course. Within each item, use a heading and a link with the lesson title. Try navigating with Tab. The order should match the reading order."],
    ["Size the layout", "On the list set display: grid and gap: 16px. Use grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)). Each column can grow to share space. Below 240px a single column can shrink to fit."],
    ["Test boundaries", "Two 240px columns plus one 16px gap need 496px of content width. Resize from 496px to 495px and watch the second item move below the first. Test long course names and zoom in. Keep keyboard focus visible."]
  ], question: "How wide must the content area be for two 240px columns with a 16px gap?", answer: "496px. Add the two column widths and one gap." },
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
  ], question: "What should you include if you have no performance metrics?", answer: "Describe the feature and the tests you ran, using details you can explain in an interview." },
  ml: { title: "Machine Learning Foundations", summary: "Track a model from training to a fair evaluation.", steps: [
    ["Split the data", "Set aside a test set before tuning. Train on the training set and choose settings using validation data."],
    ["Set a baseline", "If 95 of 100 cases are negative, predicting negative every time gives 95% accuracy and zero recall for positives."],
    ["Measure the trade-off", "For 50 true positives, 10 false positives, and 25 false negatives, precision is 50/60 and recall is 50/75."]
  ], question: "Which metric shows the share of actual positives the model caught?", answer: "Recall. Divide true positives by all actual positives, including false negatives." },
  vlsi: { title: "Digital Logic & VLSI", summary: "Follow data through a clocked register and spot timing limits.", steps: [
    ["Launch", "A rising clock edge launches a new value from the first register."],
    ["Propagate", "The value travels through combinational logic. For a simple setup estimate, add clock-to-Q delay, logic delay, and setup time."],
    ["Capture", "The next register samples on the next edge. A 1 ns launch delay, 6 ns logic path, and 1 ns setup time require a period of at least 8 ns before clock margins."]
  ], question: "Which delay typically limits the fastest safe clock?", answer: "The longest register-to-register path, with setup time and clock margins included." },
  networking: { title: "Computer Networks", summary: "Trace a browser request through DNS, a connection, and HTTP.", steps: [
    ["Find the server", "DNS maps the hostname to an IP address. A cached answer may skip the external lookup."],
    ["Set up transport", "For HTTPS over TCP, the client opens a connection and establishes TLS before sending the request."],
    ["Read the response", "The server returns an HTTP status and response body. An HTTP 404 means a server responded but did not find the resource."]
  ], question: "Does an HTTP 404 prove that DNS failed?", answer: "No. A server sent the HTTP response, so the request reached a server." },
  git: { title: "Git & GitHub Workflow", summary: "Follow a code change from your laptop through review.", steps: [
    ["Make a branch", "Create a branch from the current main branch so you can work independently."],
    ["Review and commit", "Inspect the diff, stage the intended files, and commit a coherent change."],
    ["Open a pull request", "Push your branch, explain what changed, and use review and test results before merging."]
  ], question: "Does committing locally make the change visible on GitHub?", answer: "No. Push the branch to the remote first." },
  statistics: { title: "Statistics for Data Analysis", summary: "See how an outlier affects two measures of the center.", steps: [
    ["Order the values", "Take five commute times in minutes: 12, 14, 16, 18, and 90."],
    ["Compare the summaries", "The mean is 150 ÷ 5 = 30 minutes. The median is the middle value, 16 minutes."],
    ["Explain the gap", "The 90-minute commute pulls the mean up. Report the median when you want a typical trip and explain any unusual values."]
  ], question: "What happens to the median if 90 becomes 120?", answer: "It stays at 16 because the middle observation does not change." }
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
