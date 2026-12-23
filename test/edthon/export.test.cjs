const {test}=require("node:test");
const assert=require("node:assert/strict");
const ts=require("typescript");
const fs=require("node:fs");
function load(file, modules={}) {
  const source=fs.readFileSync(file,"utf8");
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  new Function("exports","require",js)(exports,id=>modules[id]);
  return exports;
}
const helper=load("src/app/api/admin/export.ts");
const briefs=load("src/app/ed-thon/briefs.ts");
const grouping=load("src/lib/edthon-export.ts");
test("CSV quotes formulas and excludes unlisted fields; XML escapes content",async()=>{
  const data=[{name:' =SUM(1,2)"<&',private:"hidden"}];
  const csv=helper.download("csv","users",["name"],data);
  assert.equal(csv.headers.get("Cache-Control"),"private, no-store");
  assert.equal(await csv.text(), 'name\r\n"\' =SUM(1,2)""<&"');
  const xml=await helper.download("xml","users",["name"],data).text();
  assert.match(xml,/&lt;&amp;/);
  assert.doesNotMatch(xml,/hidden/);
});
test("event exports require admin and include all participants with their problem",async()=>{
  let admin=false,calls=0;
  const route=load("src/app/api/admin/edthon-export/route.ts",{
    "../export":helper,"@/app/ed-thon/briefs":briefs,"@/lib/edthon-export":grouping,
    "@/lib/auth/workspace":{workspace:async role=>admin && role==="admin"},
    "@/lib/db-server":{queryDb:async()=>{calls++;return {rows:Array.from({length:30},(_,i)=>({problem_id:i?"PS07":null}))}}}
  });
  const req=new Request("https://example.test/?event=2e42bff1-4563-44de-859b-5ab001232027&format=xml");
  assert.equal((await route.GET(req)).status,403);
  assert.equal(calls,0);
  admin=true;
  const xml=await (await route.GET(req)).text();
  assert.equal(xml.match(/<record>/g).length,30);
  assert.ok(xml.includes(briefs.problemLabel("PS07")));
  assert.ok(xml.includes("Not recorded"));
});

test("team exports keep same-name teams separate and put leads before members",()=>{
 const rows=grouping.groupEdthonParticipants([
  {entry_id:'a',team_name:'Builders',role:'Member',name:'Member',email:'a@example.test',verified:false},
  {entry_id:'b',team_name:'Builders',role:'Lead',name:'Other lead',verified:true},
  {entry_id:'a',team_name:'Builders',role:'Lead',name:'Lead',email:'z@example.test',verified:true},
  {entry_id:'c',role:'Lead',name:'Solo',verified:true},
 ]);
 const team=rows.filter(row=>row.entry_id==='a');
 assert.equal(team[0].role,'Lead');assert.equal(team[1].role,'Member');
 assert.equal(team[1].lead_email,'z@example.test');assert.equal(team[0].team_size,2);
 assert.equal(team[0].verified_members,1);
 assert.notEqual(team[0].team_number,rows.find(row=>row.entry_id==='b').team_number);
 assert.equal(rows.find(row=>row.entry_id==='c').team_name,'Solo registration');
});
