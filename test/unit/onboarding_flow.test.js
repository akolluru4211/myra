import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Onboarding Save Flow & Security Hardening", () => {
  const onboardingFilePath = path.join(process.cwd(), "src", "app", "onboarding", "page.tsx");
  const onboardingSource = fs.readFileSync(onboardingFilePath, "utf8");


  const auth = fs.readFileSync("src/lib/auth-context.tsx", "utf8");
  const route = fs.readFileSync("src/app/api/onboarding/preferences/route.ts", "utf8");

  it("offers goals without inventing academic data or selecting defaults", () => {
    assert.match(onboardingSource, /useState<string\[\]>\(\[\]\)/);
    assert.doesNotMatch(onboardingSource + route, /cgpa|graduation_year|graduationYear/i);
    assert.match(onboardingSource, /selected.includes\(opt.id\)/);
  });

  it("scopes drafts to the authenticated user and clears them on logout", () => {
    assert(onboardingSource.includes('edworld_onboarding_draft_${user.uid}'));
    assert(onboardingSource.includes("localStorage.getItem(draftKey)"));
    assert(onboardingSource.includes("localStorage.setItem(draftKey, JSON.stringify(next))"));
    assert(auth.includes('localStorage.removeItem(`edworld_onboarding_draft_${user.uid}`)'));
  });

  it("awaits a successful save before clearing drafts or navigating", () => {
    const submit = onboardingSource.slice(onboardingSource.indexOf("const handleSave"));
    const positions = ["if (busy.current", "busy.current = true", "await fetch(", "if (!res.ok || result?.success !== true) throw", "localStorage.removeItem(draftKey)", "router.replace("].map(part => submit.indexOf(part));
    assert(positions.every((pos,i) => pos >= 0 && (!i || positions[i-1] < pos)));
    assert.match(route, /WITH completed AS [\s\S]+UPDATE public.profiles SET onboarding_completed = true WHERE id = \$1::uuid RETURNING id[\s\S]+INSERT INTO public.student_preferences[\s\S]+FROM completed/);
  });

  it("keeps inputs on error and permits retry without duplicate saves", () => {
    const failure = onboardingSource.split("catch (e: unknown)")[1].split("return (")[0];
    assert.match(failure, /setError[\s\S]*busy.current = false;[\s\S]*setSaving\(false\)/);
    assert.doesNotMatch(failure, /setSelected|removeItem|router\./);
    assert.match(onboardingSource, /error \? "Retry"/);
    for (const role of ["student", "professional"]) {
      const form = fs.readFileSync("src/app/onboarding/"+role+"/page.tsx","utf8");
      assert.match(form, /if \(saving\) return;[\s\S]+await updateUserProfile[\s\S]+catch \{\s*setError/);
    }
  });

  it("only resumes validated destinations and falls back to dashboard", () => {
    assert(onboardingSource.includes('validateRedirectDestination(new URLSearchParams(window.location.search).get("resume"))'));
    assert(onboardingSource.includes('router.replace(target && !target.startsWith("/onboarding") ? target : "/dashboard")'));
  });

  it("rejects unauthenticated and invalid saves, and never succeeds for missing profiles", async () => {
    const ts = await import("typescript");
    const compiled = ts.transpileModule(route, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
    let userId = null;
    const calls = [];
    const deps = {
      "next/server": {NextResponse: Response},
      "@/lib/studio/studio-auth": {
        requireStudioAuth: async () => userId && {userId},
        sanitizeStringArray: value => Array.isArray(value) ? value : [],
      },
      "@/lib/db-server": {queryDb: async (_, args) => {
        calls.push(args);
        return {rows: calls.length === 1 ? [] : [{user_id: args[0]}]};
      }},
    };
    const api = {};
    new Function("exports", "require", compiled.outputText)(api, name => deps[name]);
    const save = body => api.POST({json: async () => body});
    const valid = {goals:["learn_new_skills"], userId:"other"};
    assert.equal((await save(valid)).status,401);
    userId = "student";
    for (const body of [null, {}, {goals:[]}, {goals:["invalid"]}, {...valid, skipped:true}, {...valid, skipped:"false"}]) {
      assert.equal((await save(body)).status,400);
    }
    assert.equal(calls.length,0);
    assert.equal((await save(valid)).status,409);
    assert.equal((await save(valid)).status,200);
    assert.deepEqual(calls[1],["student",JSON.stringify(valid.goals),false]);
    assert.equal((await save({goals:["just_explore"], skipped:true})).status,200);
    assert.equal(calls[2][2],true);
  });
});
