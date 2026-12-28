const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const code = ts.transpileModule(require("node:fs").readFileSync("src/app/api/ai/myra/route.ts","utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function setup(user, complete) {
  const deps = {
    NextResponse: Response, resolveAuthenticatedUser: async () => user,
    rateLimit: () => ({ allowed: true }), UniversalAI: { complete },
    getDbPool: () => ({ query: async ({text,values}) => {
      assert.deepEqual(values, ["owner"]);
      return {rows: [text.includes("career_evidence") ? {title:"Library app"} : {course_slug:"sql",completed:3}]};
    }})
  };
  const mod = {};
  new Function("exports","require",code)(mod,() => deps);
  return body => mod.POST({json: async () => body});
}

test("Myra requires authentication before using context", async () => {
  assert.equal((await setup(null)({question:"study"})).status,401);
});
test("Myra guides use the session owner and never call AI by default", async () => {
  let calls = 0;
  const ask = setup({userId:"owner"}, async () => calls++);
  const result = await (await ask({userId:"other",question:"study"})).json();
  assert.match(result.text,/sql.*3 lessons/);
  assert.equal(result.action.href,"/learn");
  assert.equal(calls,0);
});
test("Provider failures return a labelled project guide", async () => {
  const ask = setup({userId:"owner"}, async () => { throw Error("quota"); });
  const result = await (await ask({question:"project interview",ai:true})).json();
  assert.match(result.mode,/unavailable/);
  assert.match(result.text,/Library app/);
  assert.equal(result.action.href,"/interviews");
});
test("AI mode uses student context and returns the provider response", async () => {
  const ask = setup({userId:"owner"}, async ({prompt}) => ({text:JSON.parse(prompt).project}));
  assert.equal((await (await ask({question:"review",ai:true})).json()).text,"Library app");
});
test('Myra provides an honest gig guide with a real EdGig destination',async()=>{
 let calls=0;const ask=setup({userId:'owner'},async()=>calls++);
 const result=await (await ask({question:'Find freelance gig work'})).json();
 assert.equal(result.mode,'Guide');assert.equal(result.action.href,'/freelance');assert.match(result.text,/graded assignments/);assert.equal(calls,0);
});
