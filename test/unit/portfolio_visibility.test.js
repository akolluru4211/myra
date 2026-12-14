const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const labels = {};
new Function("exports", ts.transpileModule(fs.readFileSync("src/lib/skill-labels.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(labels);

test("Student IDs support legacy and structured skills without rendering raw objects", () => {
  assert.deepEqual(labels.skillLabels([" SQL ", { name: "SQL" }, { id: "js", name: "JavaScript", effectiveLevel: 2 }, null, {}, { id: "CSS" }]), ["SQL", "JavaScript", "CSS"]);
  assert.deepEqual(labels.skillLabels(null), []);
});

const source = fs.readFileSync("src/app/api/profile/public/[username]/route.ts", "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

async function lookup(profile, viewer = null) {
  const supabase = {
    auth: { getUser: async () => ({ data: { user: viewer } }) },
    from() { return this; },
    select() { return this; },
    eq() { return this; },
    order() { return { data: [] }; },
  };
  const modules = {
    "@/lib/skill-labels": labels,
    "@/lib/supabase/server": { createClient: () => supabase },
    "@/lib/otp-service": {},
    "@/lib/api-response": {
      apiSuccess: data => Response.json(data),
      apiError: (code, message, status) => Response.json({ code }, { status }),
    },
    "@/lib/db-server": {
      async queryDb(sql, args) {
        if (sql.includes("FROM public.profiles")) {
          assert.match(sql, /lower\(username\) = lower\(\$1\)/);
          assert.doesNotMatch(sql, /email|ilike|update/i);
          return { rows: profile ? [profile] : [] };
        }
        assert.match(sql, /user_id = \$1::uuid AND visibility = 'portfolio'/);
        assert.deepEqual(args, [profile.id]);
        return { rows: [{ title: "Map", individual_contribution: "Tested routes", demo_url: "https://example.org/demo", evidence_url: "javascript:void(0)" }] };
      },
    },
  };
  const route = {};
  new Function("exports", "require", code)(route, id => modules[id]);
  return route.GET({ cookies: new Map(), headers: new Headers() }, { params: { username: "student" } });
}

test("Unknown, private and underage profiles are unavailable to other viewers", async () => {
  for (const profile of [null, { id: "student", is_public: false, age_band: "18+" }, { id: "student", is_public: true, age_band: "13-15" }]) {
    assert.equal((await lookup(profile, { id: "other" })).status, 404);
  }
});

test("Owner preview stays private and excludes unpublished profile arrays", async () => {
  const response = await lookup({ id: "student", is_public: false, projects: [{ title: "Draft" }] }, { id: "student" });
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const result = await response.json();
  assert.equal(result.isPublic, false);
  assert.equal(result.isOwner, true);
  assert.deepEqual(result.projects.map(p => p.title), ["Map"]);
});

test("Public evidence preserves contributions and filters unsafe links", async () => {
  const response = await lookup({ id: "student", age_band: "18+", is_public: true });
  const result = await response.json();
  assert.equal(result.projects[0].individualContribution, "Tested routes");
  assert.equal(result.projects[0].liveUrl, "https://example.org/demo");
  assert.equal(result.projects[0].githubUrl, null);
});
