const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const api={};
new Function('exports',ts.transpileModule(fs.readFileSync('src/lib/edthon-submission.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(api);
test('solo projects omit contribution fields and teams reject forged or oversized contributions',()=>{
  const check=api.projectContributions;
  assert.deepEqual(check([],[],[],['a']),[]);
  assert.equal(check(['a'],['role'],['note'],['a']),null);
  assert.equal(check(['a','a'],['',''],['',''],['a','b']),null);
  assert.equal(check(['a','c'],['',''],['',''],['a','b']),null);
  assert.equal(check(['a','b'],['x'.repeat(101),''],['',''],['a','b']),null);
  assert.equal(check(['a','b'],['',''],['x'.repeat(1001),''],['a','b']),null);
  assert.deepEqual(check(['a','b'],[' Design ',''],[' Prototyped UI ',''],['a','b']),[
    {memberId:'a',role:'Design',remarks:'Prototyped UI'},{memberId:'b',role:'',remarks:''}
  ]);
});
