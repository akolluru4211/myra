const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');

test('mentor reads confirmed work before team remarks and excludes unverified and unsubmitted work',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create table edthon_entries(id int,event_id int,project_version int,problem_id text,project_url text,refunded_at timestamptz,team_contributions jsonb);
      create table edthon_members(id int,entry_id int,verified_at timestamptz);
      create table edthon_contribution_records(member_id int,confirmed_at timestamptz,content jsonb);
      insert into edthon_entries values(1,2,1,'PS02','https://example.test',null,'[{"memberId":"3","remarks":"draft classification tests"},{"memberId":"4","remarks":"built the importer"}]');
      insert into edthon_members values(3,1,now()),(4,1,now()),(5,1,null);
      insert into edthon_contribution_records values(3,now(),'{"role":"tester","work":"measured false positives"}'),(4,null,'{"work":"private draft"}');`);
    const source=fs.readFileSync('src/app/admin/ed-thon/page.tsx','utf8');
    const sql=source.match(/`(select r\.id,r\.problem_id,r\.project_version,[\s\S]*?)`/)[1];
    const read=async()=>(await db.query(sql,[1,2])).rows;
    assert.deepEqual((await read())[0].contributions,[
      {source:'Student confirmed',role:'tester',work:'measured false positives'},
      {source:'Team submission',role:null,work:'built the importer'}
    ]);
    await db.exec('update edthon_entries set project_url=null');
    assert.equal((await read()).length,0);
  } finally { await db.close(); }
});
