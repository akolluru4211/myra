const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(file, deps) {
  const exports = {};
  const { outputText } = ts.transpileModule(fs.readFileSync('src/' + file + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  new Function('exports', 'require', 'process', outputText)(exports, key => deps[key], {
    env: { RAZORPAY_KEY_ID: 'test', RAZORPAY_KEY_SECRET: 'test' }
  });
  return exports;
}

for (const [band, pending, configured, expected] of [
  [undefined, false, true, 'profile'],
  [null, false, true, 'ready'],
  ['13-15', false, true, 'ready'],
  ['suspended', false, true, 'restricted'],
  ['16-18', false, true, 'ready'],
  ['18+', true, true, 'pending'],
  ['18+', false, false, 'disabled'],
  ['18+', false, true, 'ready']
]) {
  test('checkout state ' + expected + ' ' + band, async () => {
    const client = {
      async query(sql) {
        if (sql.includes('FROM public.profiles')) return { rows: band === undefined ? [] : [{age_band: band, suspended:band === 'suspended'}] };
        return { rows: pending && sql.includes('SELECT 1 FROM public.billing_settlement_queue WHERE') ? [{}] : [] };
      },
      release() {}
    };
    const route = load('app/api/billing/status/route', {
      'next/server': { NextResponse: Response },
      '@/lib/auth/server-auth': { resolveAuthenticatedUser: async () => ({ userId: 'student' }) },
      '@/lib/db-server': { getDbPool: () => ({ connect: async () => client }) },
      '@/lib/billing/subscription-expiry': { computeSubscriptionExpirySummary: () => ({ isExpired: false }) },
      '@/lib/billing/settlement': { liveCheckoutConfigured: () => configured }
    });
    const result = await (await route.GET({})).json();
    assert.equal(result.checkoutState, expected);
    assert.equal(result.checkoutAvailable, expected === 'ready');
  });
}

test('only verified Plus captures queue for bank confirmation', async () => {
  const writes = [];
  const order = { id: 'order_X', amount: 19900, currency: 'INR',
    notes: { userId: 'student', plan: 'premium', cycle: 'monthly', priceVersion: '2' } };
  const payment = { id: 'pay_X', order_id: order.id, status: 'captured', amount_refunded: 0, amount: 19900, currency: 'INR' };
  let current = payment;
  class Gateway {
    orders = { fetch: async () => order };
    payments = { fetch: async () => current };
  }
  const {recordCapturedPayment} = load('lib/billing/settlement', {
    razorpay: { default: Gateway },
    './plans': load('lib/billing/plans', {}),
    '@/lib/db-server': { queryDb: async sql => writes.push(sql) }
  });
  const record = owner => recordCapturedPayment(payment.id, order.id, owner);
  assert.equal(await record('other'), null);
  for (const patch of [{amount: 9900}, {status: 'authorized'}, {amount_refunded: 1}, {order_id: 'order_Y'}]) {
    current = {...payment, ...patch};
    assert.equal(await record('student'), null);
  }
  assert.equal(writes.length, 0);
  current = payment;
  assert.equal((await record('student')).amount, 19900);
  assert.equal(writes.length, 1);
  assert.match(writes[0], /INSERT INTO public.billing_settlement_queue/);
  assert.match(writes[0], /ON CONFLICT \(payment_id\) DO NOTHING/);
});

test('EdThon requires a matching paid link and a captured, unrefunded payment', async () => {
  const writes = [];
  const payment = {id:'pay_X',status:'captured',amount:19900,amount_refunded:0,currency:'INR'};
  class Gateway { payments = {fetch:async () => payment}; }
  const {confirmEntry} = load('lib/billing/edthon', {
    razorpay: {default:Gateway},
    './settlement': {razorpayCredentials:()=>({})},
    '@/lib/db-server': {queryDb:async sql => { writes.push(sql); return {rowCount:1}; }}
  });
  const entry = {id:'student-entry',amount:19900,link_id:'plink_X'};
  const link = {id:'plink_X',reference_id:entry.id,status:'paid',currency:'INR',amount:19900,
    amount_paid:19900,payments:[{payment_id:'pay_X'}]};
  for (const patch of [{id:'other'}, {reference_id:'other'}, {amount_paid:100}, {status:'created'}, {currency:'USD'}]) {
    assert.equal(await confirmEntry(entry,{...link,...patch}),false);
  }
  assert.equal(await confirmEntry(entry,link,'pay_Y'),false);
  payment.amount_refunded = 100;
  assert.equal(await confirmEntry(entry,link),false);
  payment.amount_refunded = 0;
  assert.equal(writes.length,0);
  assert.equal(await confirmEntry(entry,link),true);
  assert.match(writes[0],/registered_at=coalesce/);
  assert.match(writes[0],/refunded_at is null/);
});

test('EdThon free entry skips checkout and paid entry reuses its personal link', async () => {
  let amount = 0, linkId = null, calls = 0, deadline = Math.floor(Date.now()/1000)+3600;
  const file = fs.readFileSync('src/app/ed-thon/page.tsx','utf8').split('async function register(')[0];
  const js = ts.transpileModule(file+'\nexport {checkout}',{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
  }}).outputText;
  const modules = {
    '@/lib/db-server': {queryDb:async sql => {
      if (sql.includes('select e.title')) return {rows:[{title:'QA',price_paise:amount,age_band:null,deadline}]};
      if (sql.startsWith('insert')) return {rows:[{id:'entry',amount,registered_at:!amount,link_id:linkId}]};
      linkId='plink_X';
    }},
    '@/lib/billing/settlement': {liveCheckoutConfigured:()=>true},
    '@/lib/billing/edthon': {gateway:()=>({paymentLink:{
      create:async data => {calls++;assert.equal(data.amount,19900);return {id:'plink_X',status:'created',short_url:'https://rzp.io/x'};},
      fetch:async id => {assert.equal(id,linkId);return {status:'created',short_url:'https://rzp.io/x'};}
    }})}
  };
  const api = {};
  new Function('exports','require',js)(api,k=>modules[k]);
  assert.equal(await api.checkout('student','event'),'registered');
  assert.equal(calls,0);
  amount=19900;
  deadline -= 3000;
  assert.equal(await api.checkout("student","event"),"closed");
  assert.equal(calls,0);
  deadline += 3000;
  for (let i=0;i<2;i++) assert.equal(await api.checkout('student','event'),'https://rzp.io/x');
  assert.equal(calls,1);
});

test('EdThon calendar escapes user text and keeps the local all-day date',()=>{
  const {calendar}=load('lib/edthon-calendar',{});
  const body=calendar({id:'example',title:'Build, test\nATTENDEE:example',venue:'世界'.repeat(60),event_date:'2026-12-16'});
  assert.ok(body.includes('DTSTART;VALUE=DATE:20261216\r\n'));
  assert.ok(body.includes('SUMMARY:Build\\, test\\nATTENDEE:example'));
  assert.ok(body.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
});
test('EdThon material handler rejects missing records and serves PDF inline',async()=>{
  const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const {GET}=load('app/api/edthon/material/route',{
    'next/headers':{cookies:()=>({get:()=>undefined})},
    '@/lib/auth/verified-session':{resolveVerifiedSession:async()=>({userId:'student'})},
    '@/lib/db-server':{queryDb:async(sql,params)=>{
      assert.match(sql,/invitee_id=\$2/);
      assert.match(sql,/r.registered_at is not null and r.refunded_at is null/);
      assert.equal(params[1],'student');
      return {rows:params[2]==='pdf'?[{pdf:Buffer.from('%PDF-1.4')}]:[]};
    }}
  });
  const get=kind=>GET(new Request('https://example.org/?id='+id+'&kind='+kind));
  assert.equal((await get('calendar')).status,404);
  assert.equal((await get('other')).status,400);
  const pdf=await get('pdf');
  assert.equal(pdf.headers.get('content-type'),'application/pdf');
  assert.equal(await pdf.text(),'%PDF-1.4');
});

test('EdThon requires three teammates for a four-person team',()=>{
  const {teammates}=load('lib/edthon-submission',{});
  assert.deepEqual(teammates([' A ','B','C'],4),['A','B','C']);
  for(const names of [['a','b'],['a','A','b'],['a','b',' ']]) assert.equal(teammates(names,4),null);
});
test('EdThon accepts PowerPoint and restricts project links',()=>{
  const {projectLink,deckType}=load('lib/edthon-submission',{});
  for(const url of ['https://github.com/team/demo','https://team-demo.vercel.app/']) assert.equal(projectLink(url),url);
  for(const url of ['https://github.com.bad.example/team/demo','javascript:1','https://github.com/me','https://user@demo.vercel.app']) assert.equal(projectLink(url),null);
  const bytes=Buffer.alloc(800);
  assert.equal(deckType('slides.pptx',bytes),null);
  bytes.writeUInt32LE(0x04034b50);bytes.write('ppt/presentation.xml [Content_Types].xml',40);
  assert.equal(deckType('slides.pptx',bytes),'pptx');
  bytes.write('vbaProject.bin',150);
  assert.equal(deckType('slides.pptx',bytes),null);
});
test('EdThon calendar includes both 6 PM IST boundaries',()=>{
  const {calendar}=load('lib/edthon-calendar',{});
  const text=calendar({id:'demo',title:'EdThon',venue:'Online',starts_at:new Date('2027-01-23T18:00:00+05:30'),ends_at:new Date('2027-01-24T18:00:00+05:30')});
  assert.ok(text.includes('DTSTART:20270123T123000Z'));
  assert.ok(text.includes('DTEND:20270124T123000Z'));
});
test('EdThon accepts up to three distinct teammate addresses separate from the lead',()=>{
  const {teamEmails}=load('lib/edthon-submission',{});
  const emails=['a@example.org','b@example.org','c@example.org'];
  assert.deepEqual(teamEmails([' A@example.org ',...emails.slice(1)],'lead@example.org'),emails);
  for(const extra of ['A@example.org','lead@example.org','invalid','']) {
    assert.equal(teamEmails([...emails.slice(0,2),extra],'Lead@example.org'),null);
  }
  assert.deepEqual(teamEmails(emails.slice(1),'lead@example.org'),emails.slice(1));
  assert.deepEqual(teamEmails([],'lead@example.org'),[]);
  assert.equal(teamEmails([...emails,'d@example.org'],'lead@example.org'),null);
});

test('EdThon project update is scoped to a fully verified lead with approved slides',async()=>{
  let approved=false;
  const {POST}=load('app/api/edthon/submission/route',{
    '@/app/ed-thon/january':load('app/ed-thon/january',{}),
    'next/headers':{cookies:()=>({get:()=>({value:'session'})})},
    '@/lib/auth/verified-session':{resolveVerifiedSession:async()=>({userId:'lead'})},
    '@/lib/edthon-submission':load('lib/edthon-submission',{}),
    '@/lib/db-server':{queryDb:async(sql,args)=>{
      if(sql.startsWith('select m.id')) {
        assert.match(sql,/r.user_id=\$2/);
        assert.match(sql,/m.verified_at is not null/);
        assert.equal(args[1],'lead');
        return {rows:[{id:'solo-member'}]};
      }
      assert.match(sql,/r.user_id=\$2/);
      assert.match(sql,/m.verified_at is not null/);
      assert.match(sql,/r.deck_review='approved'/);
      assert.equal(args[1],'lead');
      assert.equal(args[3],'[]');
      return {rowCount:approved?1:0};
    }}
  });
  for (approved of [false,true]) {
    const response=await POST(new Request('https://example.org/api/edthon/submission',{
      method:'POST',headers:{origin:'https://example.org'},
      body:new URLSearchParams({event:'2e42bff1-4563-44de-859b-5ab001232027',project:'https://github.com/team/project'})
    }));
    assert.equal(new URL(response.headers.get('location')).pathname,'/ed-thon/2027');
    assert.equal(new URL(response.headers.get('location')).searchParams.get('status'),approved?'submitted':'unavailable');
  }
});
