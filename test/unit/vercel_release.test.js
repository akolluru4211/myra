const {test}=require('node:test');
const assert=require('node:assert/strict');

test('Vercel deployment outputs reject invalid hosts and EdThon smoke checks reject blank/error pages',async()=>{
  const {releaseUrl,verifyEdthonPage}=await import('../../scripts/verify-vercel-release.mjs');
  assert.equal(releaseUrl({url:'myra-example.vercel.app'}),'https://myra-example.vercel.app');
  assert.equal(releaseUrl({deployment:{url:'https://myra-example.vercel.app'}}),'https://myra-example.vercel.app');
  for(const url of ['https://example.com','https://myra.vercel.app\nurl=evil','http://myra.vercel.app','https://myra.vercel.app/path'])assert.throws(()=>releaseUrl({url}));
  for(const html of ['', 'Request Blocked', 'Loading', 'Internal Server Error'])assert.throws(()=>verifyEdthonPage(html));
  assert.doesNotThrow(()=>verifyEdthonPage('ChatGPT Plus participation certificate PS01 PS18 Free entry Register your team'));
});
