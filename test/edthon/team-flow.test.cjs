const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"), ts=require("typescript");
const {PGlite}=require("@electric-sql/pglite");
test("EdThon teams of one to four verify by invited account",async()=>{
 const pg=new PGlite(), sent=[];
 let actor="11111111-1111-4111-8111-111111111111";
 const ids=[actor,"22222222-2222-4222-8222-222222222222","33333333-3333-4333-8333-333333333333","44444444-4444-4444-8444-444444444444"];
 const event="2e42bff1-4563-44de-859b-5ab001232027";
 const query=async(sql,args=[])=>{const r=await pg.query(sql,args);return {rows:r.rows,rowCount:r.rows.length||r.affectedRows||0};};
 const db={query,release(){}};
 const modules={
  "next/headers":{cookies:()=>({get:()=>({value:actor})})},
  "next/navigation":{redirect:path=>{const e=new Error(path);e.digest="NEXT_REDIRECT";throw e;}},
  "resend":{Resend:class{constructor(){} emails={send:async m=>{sent.push(m);return {data:{id:"test"},error:null};}};}},
  "@/lib/auth/verified-session":{resolveVerifiedSession:async()=>({userId:actor})},
  "@/lib/db-server":{queryDb:query,getDbPool:()=>({connect:async()=>db})},
  "./january":{eventId:event,eventUrl:"https://www.edworld.co.in/ed-thon/2027"},
  "@/lib/edthon-mail":{edthonSender:"ed-thon@edworld.co.in",edthonReply:"office@edworld.co.in"}
 };
 function load(file){const exports={};const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const req=id=>modules[id]|| (id==="@/lib/edthon-submission"?load("src/lib/edthon-submission.ts"):require(id));
  new Function("exports","require","module",js)(exports,req,{exports});return exports;}
 try{
 await pg.exec("create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),deleted_at timestamptz); create table public.profiles(id uuid primary key); create table edthon_events(id uuid primary key,team_size int,is_visible boolean,price_paise int,invitee_id uuid,registration_deadline timestamptz); create table edthon_entries(id uuid primary key default gen_random_uuid(),event_id uuid,user_id uuid,amount int,team_name text,problem_id text,registered_at timestamptz,teammates text[],refunded_at timestamptz,unique(event_id,user_id)); create table edthon_members(id uuid primary key default gen_random_uuid(),entry_id uuid,event_id uuid,email text,user_id uuid,full_name text,institution text,verified_at timestamptz,attempted_at timestamptz,sent_at timestamptz,unique(entry_id,email),unique(event_id,user_id));");
 for(let i=0;i<ids.length;i++){await query("insert into auth.users(id,email) values($1,$2)",[ids[i],String(i)+"@example.test"]);await query("insert into profiles values($1)",[ids[i]]);}
 await pg.exec(fs.readFileSync('supabase/migrations/20261222000001_edthon_team_updates.sql','utf8'));
 await pg.exec(fs.readFileSync('supabase/migrations/20261223000001_edthon_contact_details.sql','utf8'));
 await query("insert into edthon_events values($1,4,true,0,null,now()+interval '1 day')",[event]);
 process.env.RESEND_API_KEY="test";
 modules["./briefs"]=load("src/app/ed-thon/briefs.ts");
 const actions=load("src/app/ed-thon/team-actions.ts");
 const form=(name,emails=[])=>{const f=new FormData();f.set("name",name);f.set("phone","9876543210");f.set("area","Hyderabad");f.set("participantEmail",ids.indexOf(actor)+"@example.test");f.set("school","College");f.set("team",name);f.set("problem","PS07");for(const e of emails)f.append("email",e);return f;};
 async function outcome(p,status){await assert.rejects(p,e=>e.message.includes("status="+status));}
 const bad=form("Bad");bad.set("problem","PS99");
 await outcome(actions.registerTeam(bad),"invalidTeam");
 bad.delete("problem");await outcome(actions.registerTeam(bad),"invalidTeam");
 const missing=form("Missing");missing.delete("phone");await outcome(actions.registerTeam(missing),"invalidTeam");
 const wrong=form("Wrong");wrong.set("participantEmail","other@example.test");await outcome(actions.registerTeam(wrong),"invalidTeam");
 await outcome(actions.registerTeam(form("Solo")),"registered");
 assert.equal((await query("select problem_id from edthon_entries")).rows[0].problem_id,"PS07");
 actor=ids[1];
 await outcome(actions.registerTeam(form("Team",["2@example.test","3@example.test"])),"invited");
 assert.equal(sent.length,2);assert.ok(sent.every(m=>m.text.includes("?invite=")));
 const invites=(await query("select id,email from edthon_members where verified_at is null order by email")).rows;
 actor=ids[2];const accept=form("Member");accept.set("invite",invites[0].id);
 await outcome(actions.acceptTeam(accept),"joined");
 assert.equal(sent.length,3);
 assert.equal(sent[2].to,'1@example.test');
 assert.match(sent[2].text,/Member has confirmed/);
 assert.match(sent[2].text,/remaining invitations/);
 assert.equal((await query("select registered_at from edthon_entries where user_id=$1",[ids[1]])).rows[0].registered_at,null);
 actor=ids[3];const last=form("Last");last.set("invite",invites[1].id);
 await outcome(actions.acceptTeam(last),"joined");
 assert.equal(sent.length,4);
 assert.match(sent[3].text,/You can now upload/);
 await outcome(actions.acceptTeam(last),"unavailable");
 assert.equal(sent.length,4);
 const retry=new FormData();retry.set('member',invites[1].id);
 await outcome(actions.retryJoinNotice(retry),'joined');
 assert.equal(sent.length,4);
 assert.ok((await query("select registered_at from edthon_entries where user_id=$1",[ids[1]])).rows[0].registered_at);
 actor=ids[0];const update=form("Updated lead");update.set("phone","+91 9876543210");
 await outcome(actions.updateContact(update),"contactSaved");
 assert.equal((await query("select phone from edthon_members where user_id=$1",[actor])).rows[0].phone,"+91 9876543210");
 assert.equal((await query("select phone from edthon_members where user_id=$1",[ids[1]])).rows[0].phone,"9876543210");
 actor=ids[0];last.set("participantEmail","0@example.test");await outcome(actions.acceptTeam(last),"unavailable");
 }finally{await pg.close();}
});
