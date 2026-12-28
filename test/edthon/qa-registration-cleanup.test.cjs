const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const sql=fs.readFileSync('supabase/migrations/20261228000002_remove_named_edthon_qa_registration.sql','utf8');
test('named QA cleanup preserves all accounts and other registrations, removes linked QA records, and is safe to retry',async()=>{
 const db=new PGlite();
 const qa='ac1a84a4-e4cf-45c9-b923-0daa4ee42bcf',event='2e42bff1-4563-44de-859b-5ab001232027';
 const owner='11111111-1111-4111-8111-111111111111',real='22222222-2222-4222-8222-222222222222';
 try{
  await db.exec(`create schema auth;create table auth.users(id uuid primary key,email text);
   create table public.profiles(id uuid primary key references auth.users(id),name text);
   create table public.edthon_entries(id uuid primary key,event_id uuid,user_id uuid references auth.users(id),team_name text,payment_id text);
   create table public.edthon_members(id uuid primary key,entry_id uuid references edthon_entries(id) on delete cascade,user_id uuid references auth.users(id));
   create table public.edthon_contribution_records(member_id uuid primary key references edthon_members(id) on delete cascade);
   create table public.edthon_career_reviews(id int primary key,entry_id uuid references edthon_entries(id) on delete cascade);
   create table public.edthon_passport_issues(id int primary key,member_id uuid references edthon_members(id) on delete cascade);
   create table public.edthon_passport_shares(issue_id int references edthon_passport_issues(id) on delete cascade);`);
  for(const id of [owner,real]){await db.query('insert into auth.users values($1,$2)',[id,id+'@example.test']);await db.query('insert into profiles values($1,$2)',[id,'Keep this real account']);}
  await db.query('insert into edthon_entries values($1,$2,$3,$4,null)',[qa,event,owner,'QA Career Passport verification 20261227']);
  // A real registration owned by the same student must survive too.
  await db.query('insert into edthon_entries values($1,$2,$3,$4,null)',[real,event,owner,'Real student team']);
  for(const [id,entry,user] of [[owner,qa,owner],[real,real,real]]){
   await db.query('insert into edthon_members values($1,$2,$3)',[id,entry,user]);
   await db.query('insert into edthon_contribution_records values($1)',[id]);
  }
  await db.query('insert into edthon_career_reviews values(1,$1),(2,$2)',[qa,real]);
  await db.query('insert into edthon_passport_issues values(1,$1),(2,$2)',[owner,real]);
  await db.exec('insert into edthon_passport_shares values(1),(2)');
  const accounts=await db.query('select * from auth.users order by id');
  const profiles=await db.query('select * from profiles order by id');
  await db.query('update edthon_entries set team_name=$2 where id=$1',[qa,'Real registration']);
  await assert.rejects(db.exec(sql),/does not match/);
  await db.query('update edthon_entries set team_name=$2,payment_id=$3 where id=$1',[qa,'QA Career Passport verification 20261227','pay_real']);
  await assert.rejects(db.exec(sql),/financial review/);
  await db.query('update edthon_entries set payment_id=null where id=$1',[qa]);
  await db.exec(sql);await db.exec(sql);
  assert.deepEqual((await db.query('select * from auth.users order by id')).rows,accounts.rows);
  assert.deepEqual((await db.query('select * from profiles order by id')).rows,profiles.rows);
  assert.deepEqual((await db.query('select id from edthon_entries')).rows,[{id:real}]);
  assert.deepEqual((await db.query('select id from edthon_members')).rows,[{id:real}]);
  assert.deepEqual((await db.query('select member_id from edthon_contribution_records')).rows,[{member_id:real}]);
  for(const table of ['edthon_career_reviews','edthon_passport_issues'])assert.equal((await db.query('select id from '+table)).rows[0].id,2);
  assert.deepEqual((await db.query('select issue_id from edthon_passport_shares')).rows,[{issue_id:2}]);
 }finally{await db.close();}
});
