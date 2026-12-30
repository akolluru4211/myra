const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
function load(queryDb = async () => ({rows: []})) {
  const out = {};
  new Function('exports','require',ts.transpileModule(fs.readFileSync('src/lib/edthon-dashboard.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText)(out,id=>id==='@/lib/db-server'?{queryDb}:require(id));
  return out;
}
const base = {entry_id:'entry',team_name:'Team',lead:true,registered_at:'2027-01-01',refunded_at:null,
  uploaded:false,deck_review:null,submitted:false,final_result:null,roster:[]};
test('dashboard next action follows real submission stages, lead permissions and deadline boundaries',()=>{
  const {nextEdThonStep:next}=load();
  const end='2027-01-24T18:00:00+05:30',now=Date.parse('2027-01-01');
  assert.equal(next({...base,registered_at:null},end,now).label,'Manage invitations');
  assert.equal(next(base,end,now).label,'Upload presentation');
  assert.equal(next({...base,uploaded:true},end,now).title,'Slides under review');
  assert.equal(next({...base,uploaded:true,deck_review:'revise'},end,now).label,'Upload revised slides');
  assert.equal(next({...base,uploaded:true,deck_review:'approved'},end,now).label,'Submit project link');
  assert.equal(next({...base,lead:false,uploaded:true,deck_review:'approved'},end,now).label,'View submission status');
  assert.equal(next({...base,submitted:true},end,now).label,'Record my contribution');
  assert.equal(next({...base,final_result:'participation'},end,now).label,'View feedback & passport');
  assert.equal(next({...base,final_result:'winner'},end,now).title,'Winner confirmed');
  assert.equal(next({...base,refunded_at:'2027-01-01'},end,now).title,'Registration refunded');
  assert.equal(next(base,end,Date.parse(end)).title,'Submission window closed');
  assert.equal(next({...base,submitted:true},end,Date.parse(end)).title,'Project submitted');
});

test('dashboard roster is scoped to a lead or verified teammate and excludes teammates contact details',async()=>{
  const db = new PGlite();
  const id=n=>`${String(n).padStart(8,'0')}-0000-4000-a000-000000000001`;
  const lead=id(1),mate=id(2),invited=id(3),stranger=id(4),event=id(10),entry=id(20);
  const query=async(sql,args=[])=>db.query(sql,args);
  try {
    await db.exec(`create table edthon_events(id uuid primary key,is_visible boolean,invitee_id uuid,ends_at timestamptz);
      create table edthon_entries(id uuid primary key,event_id uuid,user_id uuid,team_name text,registered_at timestamptz,
        submitted_at timestamptz,deck_version integer,refunded_at timestamptz,deck bytea,deck_review text,project_url text,final_result text);
      create table edthon_members(id uuid primary key,entry_id uuid,user_id uuid,email text,full_name text,verified_at timestamptz);`);
    await db.exec(fs.readFileSync('supabase/migrations/20261231000001_edthon_event_updates.sql','utf8'));
    await query('insert into edthon_events values($1,true,null)',[event]);
    await query("insert into edthon_entries(id,event_id,user_id,team_name,registered_at)values($1,$2,$3,'Team',now())",[entry,event,lead]);
    for(const [n,user,email,name,verified] of [[30,lead,'lead@example.test','Lead',true],[31,mate,'mate@example.test','Teammate',true],[32,invited,'private-invite@example.test','',false]]) {
      await query('insert into edthon_members values($1,$2,$3,$4,$5,case when $6 then now() end)',[id(n),entry,user,email,name,verified]);
    }
    const {readEdThonProgress:read}=load(query);
    const leadData=await read(lead,event),mateData=await read(mate,event);
    assert.equal(leadData.roster.length,3);assert.equal(leadData.lead,true);
    assert.equal(leadData.roster[0].name,'Lead');
    assert.ok(leadData.roster.some(m=>m.name==='private-invite@example.test'));
    assert.equal(mateData.lead,false);assert.equal(mateData.roster.filter(m=>m.verified).length,2);
    assert.equal(mateData.roster.find(m=>!m.verified).name,'Invited teammate');
    assert.ok(!JSON.stringify(mateData).includes('@example.test'));
    assert.equal(await read(invited,event),null);assert.equal(await read(stranger,event),null);
    // Execute the page's real event-selection query: past events stay private
    // except for their own lead/verified members on the explicit event page.
    await db.exec(`alter table edthon_events add title text,add description text,add venue text,add poster text,
      add team_size int,add starts_at timestamptz,add event_date date,
      add price_paise int,add terms text,add problem_pdf bytea,add registration_deadline timestamptz;
      alter table edthon_entries add problem_id text,add teammates text[],add team_contributions jsonb,
      add link_id text,add amount int;
      alter table edthon_members add event_id uuid;
      update edthon_events set event_date='2020-01-01',ends_at='2020-01-02';`);
    await query('update edthon_members set event_id=$1',[event]);
    const page=ts.createSourceFile('page.tsx',fs.readFileSync('src/app/ed-thon/page.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    let eventSql;
    function visit(node){if(ts.isCallExpression(node)&&node.expression.getText(page)==='queryDb'&&node.arguments[0]&&ts.isNoSubstitutionTemplateLiteral(node.arguments[0])&&node.arguments[0].text.includes('select e.id,e.title'))eventSql=node.arguments[0].text;ts.forEachChild(node,visit);}
    visit(page);assert.ok(eventSql);
    assert.equal((await query(eventSql,[lead,event])).rows.length,1);
    assert.equal((await query(eventSql,[mate,event])).rows.length,1);
    assert.equal((await query(eventSql,[null,event])).rows.length,0);
    assert.equal((await query(eventSql,[stranger,event])).rows.length,0);
    assert.equal((await query(eventSql,[invited,event])).rows.length,0);
    assert.equal((await query(eventSql,[lead,null])).rows.length,0);
    await query('update edthon_events set is_visible=false');assert.equal(await read(lead,event),null);
  } finally {await db.close();}
});
