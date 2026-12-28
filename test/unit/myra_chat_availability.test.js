const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function route({auth=true,provider=true,failDatabase=false,failProvider=false,personalize=false}={}) {
  const calls=[];
  class Unavailable extends Error {}
  const exports={};
  const requireMock=id=>({
    'next/server':{NextResponse:{json:(body,{status=200}={})=>({body,status})}},
    '@/lib/db-server':{queryDb:async sql=>{
      calls.push(sql);
      if(failDatabase)throw new Error('database offline');
      if(sql.includes('RETURNING id'))return {rows:[{id:'00000000-0000-4000-a000-000000000001'}]};
      if(sql.includes('RETURNING *'))return {rows:[{role:'assistant',content:'A real provider response'}]};
      return {rows:[]};
    }},
    '@/lib/rate-limiter':{rateLimit:()=>({allowed:true})},
    '@/lib/ai/studio-ai':{hasConfiguredAIProvider:()=>provider,StudioAIUnavailableError:Unavailable},
    '@/lib/ai/universal-ai':{UniversalAI:{complete:async()=>{
      calls.push('provider');if(failProvider)throw new Error('No configured AI provider completed the request.');
      return {text:'A real provider response',model:'test provider'};
    }}},
    '@/lib/studio/studio-auth':{requireStudioAuth:async()=>auth?{userId:'student'}:null,
      sanitizeText:v=>v,wrapUntrustedInput:(_,v)=>v,isValidUuid:()=>false},
  }[id]||require(id));
  new Function('exports','require',ts.transpileModule(fs.readFileSync('src/app/api/myra/chat/route.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText)(exports,requireMock);
  return {post:()=>exports.POST({json:async()=>({message:'Plan a study session',personalize})}),calls};
}

test('Myra treats exhausted or unavailable AI as 503 without saving a fabricated assistant answer',async()=>{
  const fixture=route({failProvider:true});const result=await fixture.post();
  assert.equal(result.status,503);assert.match(result.body.error,/study guide/);
  assert.ok(!fixture.calls.some(sql=>sql.includes("'assistant'")));
});
test('Myra offers the same honest recovery when no provider is configured',async()=>{
  const fixture=route({provider:false});const result=await fixture.post();
  assert.equal(result.status,503);assert.ok(!fixture.calls.includes('provider'));
});
test('Myra still requires a student session before touching data or AI',async()=>{
  const fixture=route({auth:false});assert.equal((await fixture.post()).status,401);assert.equal(fixture.calls.length,0);
});
test('Myra saves and returns the actual provider answer when available',async()=>{
  const fixture=route();const result=await fixture.post();
  assert.equal(result.status,200);assert.equal(result.body.reply.content,'A real provider response');
  assert.ok(fixture.calls.some(sql=>sql.includes("'assistant'")));
  assert.ok(!fixture.calls.some(sql=>sql.includes('select title,area')),'private task context stays off by default');
});
test('Myra reads optional context only after the student opts in',async()=>{
 const fixture=route({personalize:true});assert.equal((await fixture.post()).status,200);
 assert.ok(fixture.calls.some(sql=>sql.includes('select title,area')));
 assert.ok(fixture.calls.some(sql=>sql.includes('where p.id=$1::uuid')));
});
