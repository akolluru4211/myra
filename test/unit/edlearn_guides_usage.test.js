import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

async function source(path) {
  const js = ts.transpileModule(fs.readFileSync(path,"utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
}

test("Every course has uniquely addressable chapters with a diagram and every topic explained",async()=>{
  const {courseRoadmaps,chapterPath} = await source("src/lib/learn/course-roadmaps.ts");
  const data = JSON.parse(fs.readFileSync("src/lib/learn/chapter-guides.json","utf8"));
  assert.deepEqual(Object.keys(data).sort(),Object.keys(courseRoadmaps).sort());
  for(const [key,units] of Object.entries(courseRoadmaps)){
    assert.equal(new Set(units.map(([name])=>chapterPath(name))).size,units.length);
    assert.equal(data[key].length,units.length);
    for(const [title,topics] of units){
      const row=data[key].find(r=>r.title===title);
      assert.ok(row,title);
      assert.equal(row.diagram.length,3);
      assert.deepEqual(Object.keys(row.steps),topics);
      for(const text of Object.values(row.steps)) assert.ok(text.length>25,text);
    }
  }
});

test("EdMail usage follows the mailbox quota and resets exactly at 24 hours",async()=>{
  const {sendWindowExpired,formatStorage,mailboxUsage}=await source("src/lib/edmail/usage.ts");
  const start="2026-01-01T12:00:00Z";
  assert.equal(sendWindowExpired(start,Date.parse(start)+86399999),false);
  assert.equal(sendWindowExpired(start,Date.parse(start)+86400000),true);
  assert.equal(sendWindowExpired("invalid"),false);
  assert.equal(formatStorage(0),"0 B");
  assert.equal(formatStorage(1536),"1.5 KB");
  assert.equal(formatStorage(104857600),"100 MB");
  const row={storage_used_bytes:0,storage_quota_bytes:123456,daily_send_count:5,daily_send_limit:7,last_send_reset_at:new Date().toISOString()};
  assert.deepEqual(mailboxUsage(row),{storageUsedBytes:0,storageQuotaBytes:123456,dailySendCount:5,dailySendLimit:7});
  assert.equal(mailboxUsage({...row,last_send_reset_at:"2000-01-01T00:00:00Z"}).dailySendCount,0);
});
