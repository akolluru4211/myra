const {test}=require('node:test');
const assert=require('node:assert/strict');
const {NextRequest}=require('next/server');
function loadSource(file, deps={}) {
  const ts=require('typescript');
  const src=require('fs').readFileSync(require('path').resolve(__dirname,'../../src/lib/'+file+'.ts'),'utf8');
  const out={};
  new Function('exports','require',ts.transpile(src,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(out,k=>deps[k]||require(k));
  return out;
}
const {evaluateFirewall}=loadSource('firewall/waf',{'@/lib/security/sentinel-agent':loadSource('security/sentinel-agent')});
const url='https://www.edworld.co.in/ed-thon?razorpay_payment_id=pay_123456789ABCDE&razorpay_payment_link_id=plink_123456789ABCDE&razorpay_payment_link_reference_id=11111111-aaaa-4444-bbbb-000000000000&razorpay_payment_link_status=paid&razorpay_signature='+'abcdef0123456789'.repeat(4);
function inspect(value) {
  return evaluateFirewall(new NextRequest(value,{headers:{'user-agent':'Mozilla/5.0 Chrome/135.0 Safari/537.36'}}));
}
test('EdThon accepts a hosted checkout return',()=>{
  const result=inspect(url);
  assert.equal(result.blocked,false,result.reason);
});
test('EdThon still checks additional parameters',()=>{
  assert.equal(inspect(url+'&other='+encodeURIComponent('<script>alert(1)</script>')).blocked,true);
});


test('Duplicate or unrelated signature fields are still inspected',()=>{
  assert.equal(inspect(url+'&razorpay_signature='+'b'.repeat(64)).blocked,true);
  assert.equal(inspect(url.replace('/ed-thon?', '/dashboard?')).blocked,true);
});
