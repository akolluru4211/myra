const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(file, dependencies = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const exports = {};
  const env = { RAZORPAY_KEY_ID: "rzp_live_fixture", RAZORPAY_KEY_SECRET: "fixture" };
  new Function("exports", "require", "process", code)(exports, id => {
    assert.ok(id in dependencies, id);
    return dependencies[id];
  }, { env });
  return exports;
}

const plans = load("src/lib/billing/plans.ts");
test("Checkout prices in paise include ten-month annual plans", () => {
  assert.equal(plans.priceInPaise("premium", "monthly"), 19900);
  assert.equal(plans.priceInPaise("premium", "yearly"), 199000);
  assert.equal(plans.priceInPaise("pro", "monthly"), 4900);
  assert.equal(plans.priceInPaise("pro", "yearly"), 49000);
});

test("Settlement checks provider ownership, capture, refund, price version and currency", async () => {
  const order = { id: "order_1", notes: { userId: "student", plan: "premium", cycle: "monthly", priceVersion: "2" }, amount: 19900, currency: "INR" };
  const payment = { id: "pay_1", order_id: order.id, status: "captured", amount_refunded: 0, amount: 19900, currency: "INR" };
  const gateway = { orders: { fetch: async () => order }, payments: { fetch: async () => payment } };
  const { capturedPayment } = load("src/lib/billing/settlement.ts", {
    "./plans": plans, razorpay: { default: class { constructor() { return gateway; } } }, "@/lib/db-server": {}
  });
  const verify = (user = "student") => capturedPayment(payment.id, order.id, user);
  assert.equal((await verify()).amount, 19900);
  assert.equal(await verify("other"), null);
  for (const [field, value] of Object.entries({ status: "authorized", amount_refunded: 1, currency: "USD", order_id: "order_2", amount: 100 })) {
    const original = payment[field];
    payment[field] = value;
    assert.equal(await verify(), null, field);
    payment[field] = original;
  }
  payment.amount = order.amount = 9900;
  assert.equal(await verify(), null);
  delete order.notes.priceVersion;
  assert.equal((await verify()).amount, 9900);
});

test("Offline project feedback measures answer evidence and identifies its source", () => {
  const { evaluateProjectPractice } = load("src/lib/interview/practice-fallback.ts");
  const project = { title: "Campus Map", contribution: "Verified milestone controls" };
  const empty = evaluateProjectPractice(project, "I don't know");
  assert.equal(empty.score, 0);
  assert.equal(empty.improvements.length, 4);
  const detailed = evaluateProjectPractice(project, "I tested milestone controls and confirmed the settings persisted.");
  assert.equal(detailed.score, 100);
  assert.match(detailed.briefReaction, /Campus Map.*Verified milestone controls.*keyword checklist/);
});

test("Live checkout stays closed without a webhook secret", () => {
  const { liveCheckoutConfigured } = load("src/lib/billing/settlement.ts", {
    "./plans": plans, razorpay: {}, "@/lib/db-server": {}
  });
  assert.equal(liveCheckoutConfigured(), false);
});

test("Zero runnable tests do not award a perfect interview score", async () => {
  const { POST } = load("src/app/api/interview/complete/route.ts", {
    "next/server": { NextResponse: Response },
    "@/lib/studio/studio-auth": { requireStudioAuth: async () => ({ userId:"owner" }), isValidUuid: () => true },
    "@/lib/ai/studio-ai": {},
    "@/lib/db-server": { queryDb: async (sql, args) => {
      if (sql.includes("FROM public.interview_sessions")) return {rows:[{}]};
      if (sql.includes("FROM public.coding_submissions")) return {rows:[{total_tests:0,passed_tests:0}]};
      if (sql.includes("INSERT INTO public.interview_reports")) return {rows:[{score:args[2],summary:args[9]}]};
      return {rows:[]};
    }}
  });
  const response = await POST({ json: async () => ({sessionId:"qa"}) });
  const { report } = await response.json();
  assert.equal(report.score,0);
  assert.match(report.summary,/Practice only/);
});

test("Myra uses the selected goal and the signed-in student's project in guide mode", async () => {
  const { POST } = load("src/app/api/ai/myra/route.ts", {
    "next/server": { NextResponse: { json: data => data } },
    "@/lib/auth/server-auth": { resolveAuthenticatedUser: async () => ({ userId: "student-a" }) },
    "@/lib/rate-limiter": { rateLimit: () => ({ allowed: true }) },
    "@/lib/ai/universal-ai": {},
    "@/lib/db-server": { getDbPool: () => ({ query: async ({ values, text }) => ({
      rows: values[0] === "student-a" && text.includes("career_evidence") ? [{ id: "proof-1", title: "Study planner" }] : []
    }) }) }
  });
  const ask = (goal, question = "Plan my next step") => POST({ json: async () => ({ goal, question }) });
  assert.equal((await ask("learn")).action.href, "/learn");
  assert.equal((await ask("apply")).action.href, "/resumes");
  assert.equal((await ask("learn", "Help me get unstuck on my build goal: submit")).action.href, "/edbuild/teams");
  const practice = await ask("apply", "Practise a project interview");
  assert.match(practice.text, /Study planner/);
  assert.equal(practice.action.href, "/interviews?evidence=proof-1");
});
