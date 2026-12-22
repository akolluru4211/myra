const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
test('all verified participants can receive certificates without slides; winners require an approved project',async()=>{
 const db=new PGlite(),sent=[];
 const event='2e42bff1-4563-44de-859b-5ab001232027',entry='11111111-1111-4111-8111-111111111111';
 const old=process.env.RESEND_API_KEY;process.env.RESEND_API_KEY='test';
 try{
  await db.exec(`create schema auth; create table auth.users(id uuid primary key,email text,deleted_at timestamptz,email_confirmed_at timestamptz);
   create table edthon_entries(id uuid primary key,event_id uuid,deck_version int,final_result text,decided_by uuid,decided_at timestamptz,registered_at timestamptz,refunded_at timestamptz,deck bytea,deck_review text,project_url text,submitted_at timestamptz);
   create table edthon_members(id uuid primary key,entry_id uuid,event_id uuid,user_id uuid,email text,full_name text,verified_at timestamptz,certificate_message_id text,certificate_attempted_at timestamptz);`);
  const queryDb=async(sql,args)=>{const r=await db.query(sql,args);return {rows:r.rows,rowCount:r.affectedRows||r.rows.length};};
  await queryDb('insert into auth.users values($1,$2,null,now())',[entry,'participant@example.test']);
  await queryDb('insert into edthon_entries(id,event_id,deck_version,registered_at) values($1,$2,0,now())',[entry,event]);
  await queryDb('insert into edthon_members(id,entry_id,event_id,user_id,email,full_name) values($1,$1,$2,$1,$3,$4)',[entry,event,'participant@example.test','Participant']);
  const modules={resend:{Resend:class{emails={send:async(m)=>{sent.push(m);return {data:{id:'test-certificate'}};}}}},
   '@/lib/db-server':{queryDb},'@/lib/edthon-certificate':{certificate:async()=>Buffer.from('test-png')},
   '@/lib/edthon-mail':{edthonSender:'ed-thon@edworld.co.in',edthonReply:'office@edworld.co.in'},'@/app/ed-thon/january':{eventId:event}};
  const api={};new Function('exports','require',ts.transpileModule(fs.readFileSync('src/app/admin/ed-thon/results.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(api,id=>modules[id]);
  const form=new FormData();for(const [k,v] of Object.entries({entry,event,version:'0',decision:'participation',confirm:'on'}))form.set(k,v);
  assert.equal(await api.recordResult(form,entry),'stale');assert.equal(sent.length,0);
  await queryDb('update edthon_members set verified_at=now()');
  form.set('decision','winner');assert.equal(await api.recordResult(form,entry),'stale');
  form.set('decision','participation');assert.equal(await api.recordResult(form,entry),'sent');
  assert.equal(sent.length,1);assert.equal(sent[0].to,'participant@example.test');assert.equal(sent[0].attachments.length,1);
  assert.equal(await api.recordResult(form,entry),'stale');
  form.set('decision','retry');assert.equal(await api.recordResult(form,entry),'sent');assert.equal(sent.length,1);
 }finally{await db.close();if(old===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=old;}
});

