const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync("src/lib/jobs/student-listing.ts", "utf8");
const api = {};
new Function("exports", ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText)(api);
const allowed = api.studentListingAllowed;

test("Keep employer and internal roles and omit marketplaces and unsafe URLs", () => {
  assert.ok(allowed({ title: "Engineer" }));
  assert.ok(allowed({ externalUrl: "https://jobs.example.org/123" }));
  for (const externalUrl of ["https://unstop.com/jobs", "http://example.org", "https://user@example.org", "bad"]) {
    assert.equal(allowed({ externalUrl }), false);
  }
  assert.equal(allowed({ sourceName: "Devfolio" }), false);
});

test("Date-only deadlines include the final day and exact cutoffs are respected", () => {
  const now = Date.parse("2026-12-14T13:00:00Z");
  assert.ok(allowed({ applicationDeadline: "2026-12-14" }, now));
  assert.equal(allowed({ expiresAt: "2026-12-14T12:00:00Z" }, now), false);
  assert.equal(allowed({ isStale: true }, now), false);
});
