const assert = require("node:assert/strict");
const { test } = require("node:test");

const base = process.env.MYRA_TEST_URL;
const json = { "Content-Type": "application/json" };

const checks = [
  ["memory read requires a session", "", { method: "GET" }, 401],
  ["memory reset requires a session", "", { method: "DELETE" }, 401],
  ["suggestion read requires a session", "/proactive-suggestion", { method: "GET" }, 401],
  ["suggestion update requires a session", "/proactive-suggestion", { method: "POST" }, 401],
  ["malformed chat body returns a client error", "", { method: "POST", headers: json, body: "{" }, 400],
  ["public onboarding greeting still works", "", { method: "POST", headers: json, body: JSON.stringify({ mode: "onboarding", message: "start" }) }, 200],
];

for (const [name, suffix, options, expected] of checks) {
  test(name, { skip: !base && "Set MYRA_TEST_URL to a running test server." }, async () => {
    const response = await fetch(new URL("/api/ai/myra" + suffix, base), {
      ...options,
      redirect: "manual",
      signal: AbortSignal.timeout(45000),
    });
    assert.equal(response.status, expected);
    const data = await response.json();
    if (expected === 200) assert.equal(data.stage, 1);
    else if (typeof data.error === "object") assert.equal(data.error?.code, "AUTH_REQUIRED");
    else assert.equal(typeof data.error, "string");
  });
}

test("a user identifier in a cookie cannot authenticate an account", { skip: !base }, async () => {
  const response = await fetch(new URL("/api/auth/session", base), {
    headers: { Cookie: "edworld_session=00000000-0000-4000-8000-000000000001" },
    redirect: "manual",
    signal: AbortSignal.timeout(45000),
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).authenticated, false);
});

test("signed-out home opens signup", { skip: !base }, async () => {
  const response = await fetch(new URL("/", base), {
    redirect: "manual",
    signal: AbortSignal.timeout(45000),
  });
  if (response.status >= 300 && response.status < 400) {
    assert.equal(new URL(response.headers.get("location"), base).pathname, "/signup");
  } else {
    assert.equal(response.status, 200);
    assert.match(await response.text(), /NEXT_REDIRECT[^"<>]*\/signup|http-equiv="refresh"[^>]*\/signup/i);
  }
});
