const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
function load(file,deps={}){const api={};new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(api,id=>deps[id]);return api;}
const api=load('src/lib/edthon-calendar.ts');
const event={id:'2e42bff1-4563-44de-859b-5ab001232027',title:'EdThon & team',venue:'Online',event_date:'2027-01-23',starts_at:new Date('2027-01-23T18:00:00+05:30'),ends_at:new Date('2027-01-24T18:00:00+05:30')};

test('calendar providers preserve the same 24-hour event, encoding and canonical URL',()=>{
 const google=new URL(api.calendarLink(event,'google'));
 assert.equal(google.origin,'https://calendar.google.com');
 assert.equal(google.searchParams.get('dates'),'20270123T123000Z/20270124T123000Z');
 assert.equal(google.searchParams.get('text'),event.title);
 assert.ok(google.searchParams.get('details').includes('/ed-thon/2027'));
 for(const provider of ['outlook','office365']){
  const url=new URL(api.calendarLink(event,provider));
  assert.equal(url.hostname,provider==='office365'?'outlook.office.com':'outlook.live.com');
  assert.equal(url.searchParams.get('startdt'),'2027-01-23T12:30:00.000Z');
  assert.equal(url.searchParams.get('enddt'),'2027-01-24T12:30:00.000Z');
  assert.equal(url.searchParams.get('allday'),'false');
 }
 const allDay={...event,starts_at:undefined,ends_at:undefined};
 assert.equal(new URL(api.calendarLink(allDay,'google')).searchParams.get('dates'),'20270123/20270124');
 assert.match(api.calendar(allDay),/DTEND;VALUE=DATE:20270124/);
 assert.match(api.calendar(event),/METHOD:PUBLISH/);
});

test('calendar redirects use stored events and preserve enrollment checks; invalid providers never redirect',async()=>{
 let allowed=false,calls=0;
 const {GET}=load('src/app/api/edthon/material/route.ts',{
  'next/headers':{cookies:()=>({get:()=>undefined})},
  '@/lib/auth/verified-session':{resolveVerifiedSession:async()=>({userId:'student'})},
  '@/lib/edthon-calendar':api,
  '@/lib/db-server':{queryDb:async(sql,args)=>{
   calls++;assert.equal(args[1],'student');assert.match(sql,/m.verified_at is not null/);
   assert.match(sql,/r.registered_at is not null and r.refunded_at is null/);
   return {rows:allowed?[event]:[]};
  }}
 });
 const req=provider=>GET(new Request('https://www.edworld.co.in/api/edthon/material?kind=calendar&id='+event.id+'&provider='+encodeURIComponent(provider)));
 assert.equal((await req('google')).status,404);
 const before=calls;assert.equal((await req('https://evil.example')).status,400);assert.equal(calls,before);
 allowed=true;const response=await req('google');assert.equal(response.status,302);
 assert.equal(new URL(response.headers.get('location')).hostname,'calendar.google.com');
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 const ics=await GET(new Request('https://www.edworld.co.in/api/edthon/material?kind=calendar&id='+event.id));
 assert.equal(ics.headers.get('content-type'),'text/calendar; charset=utf-8');
 assert.match(await ics.text(),/DTSTART:20270123T123000Z/);
});
