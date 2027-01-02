const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const {PGlite} = require("@electric-sql/pglite");

// Load the actual Next route handlers, replacing only external services in this process.
function load(file, services) {
  const filename = path.resolve(file + ".ts");
  const js = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}
  }).outputText;
  const mod = {exports: {}};
  function dependency(name) {
    if (name in services) return services[name];
    if (name.startsWith("@/")) return load("src/" + name.slice(2), services);
    if (name.startsWith(".")) return load(path.resolve(path.dirname(filename), name), services);
    return require(name);
  }
  new Function("require", "exports", "module", js)(dependency, mod.exports, mod);
  return mod.exports;
}

test("catalogue and custom capstones retain edits and a verified project-specific print unlock", async () => {
  const db = new PGlite();
  const owner = crypto.randomUUID(), stranger = crypto.randomUUID();
  let session = owner;
  const links = new Map();
  const payments = new Map();
  const gateway = {
    paymentLink: {
      all: async ({reference_id}) => ({payment_links: [...links.values()].filter(l => l.reference_id === reference_id)}),
      create: async request => {
        assert.equal(request.amount, 59900);
        assert.equal(request.currency, "INR");
        assert.equal(request.notes.userId, owner);
        assert.ok(!links.has(request.reference_id));
        const link = {...request, id: request.reference_id, status:"created", short_url:"https://rzp.io/test"};
        links.set(link.id, link);
        return link;
      },
      fetch: async id => links.get(id)
    },
    payments: {fetch: async id => payments.get(id)}
  };
  const services = {
    "@/lib/db-server": {queryDb: (sql,args) => db.query(sql,args)},
    "@/lib/auth/server-auth": {resolveAuthenticatedUser: async () => ({userId:session})},
    "./edthon": {gateway: () => gateway}
  };
  const create = load("src/app/api/project-studio/projects/route",services).POST;
  const edit = load("src/app/api/project-studio/projects/[id]/route",services).PATCH;
  const report = load("src/app/api/project-studio/[id]/report/route",services).POST;
  const {buildCapstoneDraft} = load("src/lib/projects/capstone-draft", services);
  const {PROBLEM_STATEMENTS_DATA} = load("src/lib/projects/problem-statements-data", services);
  const req = body => ({json: async () => body});
  try {
    const migration = fs.readFileSync("supabase/migrations/20261210010000_interview_resume_project_studio.sql","utf8");
    const ddl = migration.match(/CREATE TABLE IF NOT EXISTS public\.project_documents \([\s\S]*?\n\);/i)[0];
    await db.exec("create table users(id uuid primary key); create table edbuild_projects(id uuid primary key);" + ddl);
    await db.query("insert into users values($1),($2)",[owner,stranger]);
    for (const brief of [PROBLEM_STATEMENTS_DATA[0], undefined]) {
      const title = brief?.title || "Rainwater sensor calibration";
      const draft = buildCapstoneDraft(title,brief?.problemStatement || "",brief);
      const project = await create(req({title, projectType:"Year 4 Capstone", ...draft}));
      assert.equal(project.status,201);
      const {project: saved} = await project.json();
      assert.equal(saved.architecture_notes,brief?.starterArchitecture || draft.architectureNotes);
      assert.ok(saved.implementation_details.includes(title));
      const params = {params:{id:saved.id}};
      const download = () => report(req({format:"pdf"}),params);
      const update = results => edit(req({results}),params);
      assert.equal((await update("First measured result")).status,200);
      assert.equal((await download()).status,402);
      assert.equal((await download()).status,402);
      const link = links.get(saved.id);
      link.status = "paid"; link.amount_paid = 59900;
      const payment_id = "pay_" + saved.id.replaceAll("-","");
      link.payments = [{payment_id}];
      const payment = {amount:59900,currency:"INR",status:"authorized",amount_refunded:0};
      payments.set(payment_id,payment);
      assert.equal((await download()).status,503);
      payment.status = "captured";
      for (const result of ["First measured result","Revised measured result"]) {
        assert.equal((await update(result)).status,200);
        const pdf = await download();
        assert.equal(pdf.status,200);
        assert.equal(pdf.headers.get("Content-Type"),"application/pdf");
        const bytes = Buffer.from(await pdf.arrayBuffer()).toString("latin1");
        assert.ok(bytes.startsWith("%PDF"));
        assert.ok(bytes.includes(result));
      }
      session = stranger;
      assert.equal((await download()).status,404);
      session = owner;
      payment.amount_refunded = 59900;
      assert.equal((await download()).status,503);
    }
    assert.equal(links.size,2);
  } finally { await db.close(); }
});
