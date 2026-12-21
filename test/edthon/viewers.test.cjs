const {test}=require("node:test");
const assert=require("node:assert/strict");
const {PGlite}=require("@electric-sql/pglite");
const fs=require("node:fs"),ts=require("typescript");
test("employee login is isolated, rate limited, expiring and revocable",async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create table edthon_entries(id uuid primary key);");
  for(const file of ["20261221000003_edthon_problem","20261221000004_event_viewers"]){
   const sql=fs.readFileSync("supabase/migrations/"+file+".sql","utf8");
   await db.exec(sql);await db.exec(sql);
  }
  const js=ts.transpileModule(fs.readFileSync("src/lib/event-viewer.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  let token;
  const viewer={};
  const modules={"next/headers":{cookies:()=>({get:()=>({value:token})})},"@/lib/db-server":{queryDb:async(sql,args)=>{
   const result=await db.query(sql,args);
   return {rows:result.rows,rowCount:result.rows.length||result.affectedRows};
  }}};
  new Function("exports","require",js)(viewer,id=>modules[id]||require(id));
  const email="viewer@example.test",pass="only-for-local-tests";
  await db.exec("insert into auth.users values(gen_random_uuid())");
  await db.query("insert into edworld_private.event_viewers(email,password_hash,created_by) select $1,$2,id from auth.users",[email,await viewer.passwordHash(pass)]);
  assert.equal(await viewer.isViewer(),false);
  assert.equal(await viewer.authenticateViewer(email,"wrong"),null);
  await db.exec("update edworld_private.event_viewers set failures=5");
  assert.equal(await viewer.authenticateViewer(email,pass),null);
  await db.exec("update edworld_private.event_viewers set window_start=now()-interval '16 minutes'");
  token=await viewer.authenticateViewer(email,pass);
  assert.ok(await viewer.isViewer());
  await db.exec("update edworld_private.event_viewers set expires_at=now()");
  assert.equal(await viewer.isViewer(),false);
  token=await viewer.authenticateViewer(email,pass);
  await db.exec("update edworld_private.event_viewers set disabled=true");
  assert.equal(await viewer.isViewer(),false);
  assert.equal(await viewer.authenticateViewer(email,pass),null);
 }finally{await db.close();}
});
