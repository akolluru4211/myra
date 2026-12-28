const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
test('workspace preference never grants a role; personal tasks stay owner-scoped and safe to retry',async()=>{
 const pg=new PGlite();let actor=null,authRole='STUDENT';
 const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
 const query=async(sql,args=[])=>pg.query(sql,args);const modules={};
 function load(file){if(modules[file])return modules[file];const result={};modules[file]=result;
 const dependency=id=>{
  if(id==='next/server')return {NextResponse:{json:(data,init)=>Response.json(data,init)}};
  if(id==='next/headers')return {headers:()=>new Headers(),cookies:()=>({get:()=>null})};
  if(id==='@/lib/auth/verified-session')return {resolveVerifiedSession:async()=>null};
  if(id==='@/lib/auth/admin-role')return {hasAdminRole:()=>false};
  if(id==='@/lib/db-server')return {queryDb:query,getDbPool:()=>({query})};
  if(id==='@supabase/supabase-js')return {};
  if(id==='@/lib/studio/studio-auth')return {requireStudioAuth:async()=>actor?{userId:actor,role:authRole}:null,isValidUuid:v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v)};
  if(id==='@/lib/freelance/server')return load('src/lib/freelance/server.ts');
  if(id==='@/lib/workspace')return load('src/lib/workspace.ts');
  if(id==='@/lib/auth/redirect-validator')return load('src/lib/auth/redirect-validator.ts');
  return require(id);
 };
 new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(result,dependency);return result;
 }
 const request=(body,origin='http://localhost')=>new Request('http://localhost/api/workspace',{method:'POST',headers:{host:'localhost',origin,'content-type':'application/json'},body:JSON.stringify(body)});
 try{
 await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text);alter table storage.objects enable row level security;');
 for(const migration of ['20261217000002_freelance.sql','20261228000001_workspace_and_personal_agent.sql'])await pg.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));
 for(const id of ids)await query('insert into auth.users values($1)',[id]);
 const workspace=load('src/app/api/workspace/route.ts'),tasks=load('src/app/api/myra/tasks/route.ts');
 assert.equal((await workspace.POST(request({workspace:'freelancer'}))).status,401);
 assert.equal((await tasks.GET(request({}))).status,401);
 actor=ids[0];assert.equal((await workspace.POST(request({workspace:'ADMIN'}))).status,400);
 assert.equal((await workspace.POST(request({workspace:'freelancer'},'https://evil.example'))).status,403);
 assert.equal((await workspace.POST(request({workspace:'freelancer',userId:ids[1],role:'ADMIN'}))).status,200);
 assert.equal((await (await workspace.GET(request({}))).json()).workspace,'freelancer');
 authRole='ADMIN';assert.equal((await (await workspace.GET(request({}))).json()).destination,'/admin');authRole='STUDENT';
 actor=ids[1];assert.equal((await (await workspace.GET(request({}))).json()).workspace,'student');
 actor=ids[0];const payload={title:'Prepare a project demo',detail:'Explain what I built',area:'project',requestKey:crypto.randomUUID(),userId:ids[1]};
 const first=await tasks.POST(request(payload));assert.equal(first.status,200);const id=(await first.json()).id;
 assert.equal((await (await tasks.POST(request(payload))).json()).id,id);
 assert.equal((await query('select count(*)::int n from myra_personal_tasks')).rows[0].n,1);
 assert.equal((await tasks.POST(request({...payload,requestKey:crypto.randomUUID(),dueDate:'2027-02-30'}))).status,400);
 actor=ids[1];assert.deepEqual((await (await tasks.GET(request({}))).json()).tasks,[]);
 assert.equal((await tasks.PATCH(request({id,action:'complete'}))).status,404);
 actor=ids[0];assert.equal((await tasks.PATCH(request({id,action:'complete'}))).status,200);
 assert.ok((await (await tasks.GET(request({}))).json()).tasks[0].completed_at);
 assert.equal((await tasks.PATCH(request({id,action:'reopen'}))).status,200);
 assert.equal((await (await tasks.GET(request({}))).json()).tasks[0].completed_at,null);
 assert.equal((await tasks.PATCH(request({id,action:'archive'}))).status,200);
 assert.equal((await (await tasks.GET(request({}))).json()).tasks.length,0);
 assert.equal((await query('select count(*)::int n from myra_personal_tasks')).rows[0].n,1,'archiving preserves the record');
 const policies=await query("select relname,relrowsecurity from pg_class where relname in ('myra_personal_tasks','edworld_workspace_preferences','freelance_admin_audit')");
 assert.ok(policies.rows.every(r=>r.relrowsecurity));
 }finally{await pg.close();}
});
