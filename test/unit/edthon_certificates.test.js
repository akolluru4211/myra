const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
function load(file,deps={}) {
  const out={};
  const compiled=ts.transpileModule(fs.readFileSync("src/"+file+".ts","utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  new Function("exports","require","process","setTimeout",compiled.outputText)(
    out,key=>deps[key]||require(key),{cwd:process.cwd,env:{RESEND_API_KEY:"mock"}},fn=>fn());
  return out;
}
const render=load("lib/edthon-certificate");
test("Personalised EdThon images differ by student and award",async()=>{
  const a=await render.certificate("Sam & Aya","winner","sample");
  assert.equal(a.subarray(1,4).toString(),"PNG");
  assert.equal(a.readUInt32BE(16),1500);
  assert.notDeepEqual(a,await render.certificate("Sam & Aya","participation","sample"));
  assert.notDeepEqual(a,await render.certificate("Student B","winner","sample"));
});
for(const decision of ["winner","participation","declineProject"]) test("EdThon "+decision+" sends individually and retries only missed recipients",async()=>{
  const award=decision==="declineProject"?"participation":decision;
  const accepted=new Set(),sent=[];
  const members=["1","2","3","4"].map(id=>({id,email:id+"@example.org",full_name:"Student "+id,final_result:award,submitted:decision!=="participation"}));
  let locked=false;
  const {recordResult}=load("app/admin/ed-thon/results",{
    "@/lib/edthon-certificate":render,
    "@/lib/edthon-mail":load("lib/edthon-mail"),
    "@/app/ed-thon/january":{eventId:"event"},
    "@/lib/db-server":{queryDb:async(sql,args)=>{
      if(sql.includes("set final_result")) {
        assert.match(sql,/final_result is null/);
        assert.match(sql,/project_url=\$6/);
        assert.equal(args[0],award);
        assert.equal(args[6],decision!=="participation");
        if(locked)return {rowCount:0};
        locked=true;return {rowCount:1};
      }
      if(sql.includes("returning m.id")){
        assert.match(sql,/certificate_message_id is null/);
        return {rows:members.filter(m=>!accepted.has(m.id))};
      }
      if(sql.startsWith("select count"))return {rows:[{sent:accepted.size,total:members.length}]};
      accepted.add(args[1]);
    }},
    resend:{Resend:class {emails={send:async(mail,opts)=>{
      sent.push(mail.to);
      assert.equal(mail.from,"EdThon <ed-thon@edworld.co.in>");
      assert.equal(mail.attachments[0].content.subarray(1,4).toString(),"PNG");
      assert.ok(opts.idempotencyKey.endsWith(award));
      if(decision==="declineProject"){
        assert.match(mail.text,/final project/);
        assert.match(mail.attachments[0].filename,/participation/);
      }
      if(sent.length===2)return {error:true};
      return {data:{id:"accepted"}};
    }}}}
  });
  const f=new FormData();
  f.set("entry","a".repeat(36));f.set("event","event");f.set("decision",decision);
  assert.equal(await recordResult(f,"admin"),"invalid");
  f.set("confirm","on");
  assert.equal(await recordResult(f,"admin"),"partial");
  assert.equal(await recordResult(f,"admin"),"stale");
  f.set("decision","retry");
  assert.equal(await recordResult(f,"admin"),"sent");
  assert.deepEqual(sent,[...members.map(m=>m.email),members[1].email]);
});
