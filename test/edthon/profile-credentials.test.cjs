const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
function load(path,modules={}){const out={};new Function('exports','require',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(out,id=>{if(!(id in modules))throw Error(id);return modules[id];});return out;}
test('certificate downloads bundle their assets and render a real PNG without email delivery',async()=>{
 const config=(await import('../../next.config.mjs')).default;
 const assets=config.experimental.outputFileTracingIncludes['/api/edthon/certificate'];
 for(const resource of ['edthon-logo.png','noto-sans-v27-latin-regular.ttf','resvg-js-linux-x64-gnu'])assert(assets.some(p=>p.includes(resource)));
 const api=load('src/lib/edthon-certificate.ts',{'node:fs':fs,'node:path':require('node:path'),'@resvg/resvg-js':require('@resvg/resvg-js')});
 const png=await api.certificate('Local render check','participation','LOCAL-RENDER-ONLY');
 assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(png.readUInt32BE(16),1500);assert.equal(png.readUInt32BE(20),1000);assert(png.length>15000);
});
test('EdThon certificate download requires ownership, verified membership and an organiser decision',async()=>{
 const db=new PGlite();let user={id:'11111111-1111-4111-8111-111111111111'},rendered=0;
 const member='22222222-2222-4222-8222-222222222222',event='2e42bff1-4563-44de-859b-5ab001232027';
 try{
  await db.exec(`create table edthon_entries(id uuid primary key,event_id uuid,refunded_at timestamptz,decided_at timestamptz,final_result text,project_url text,team_name text);create table edthon_members(id uuid primary key,entry_id uuid,user_id uuid,verified_at timestamptz,full_name text);`);
  await db.query('insert into edthon_entries values($1,$2,null,null,null,null,null)',[member,event]);
  await db.query('insert into edthon_members values($1,$1,$2,now(),$3)',[member,user.id,'Real student']);
  const route=load('src/app/api/edthon/certificate/route.ts',{'@/lib/edthon-career/service':{actor:async()=>user},'@/lib/db-server':{queryDb:db.query.bind(db)},'@/app/ed-thon/january':{eventId:event},'@/lib/edthon-certificate':{certificate:async(name,award,id)=>{assert.equal(name,'Real student');assert.equal(award,'participation');assert.equal(id,member);rendered++;return Buffer.from('PNG');}}});
  const request=new Request('https://www.edworld.co.in/api/edthon/certificate?member='+member);
  assert.equal((await route.GET(request)).status,404);
  await db.exec("update edthon_entries set decided_at=now(),final_result='participation'");
  const own=await route.GET(request);assert.equal(own.status,200);assert.equal(own.headers.get('cache-control'),'private, no-store');assert.equal(own.headers.get('content-type'),'image/png');
  await db.exec("update edthon_entries set team_name='EdWorld QA launch check 20261222'");assert.equal((await route.GET(request)).status,404);
  await db.exec('update edthon_entries set team_name=null');
  user={id:member};assert.equal((await route.GET(request)).status,404);
  user=null;assert.equal((await route.GET(request)).status,401);assert.equal(rendered,1);
 }finally{await db.close();}
});
test('profile credentials are derived once per owned member; drafts and refunds stay out',async()=>{
 const db=new PGlite(),owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',event='2e42bff1-4563-44de-859b-5ab001232027';
 try{
  await db.exec(`create table edthon_events(id uuid primary key,title text);create table edthon_entries(id uuid primary key,event_id uuid,team_name text,final_result text,decided_at timestamptz,refunded_at timestamptz);create table edthon_members(id uuid primary key,entry_id uuid,user_id uuid,full_name text,verified_at timestamptz);create table edthon_passport_issues(id uuid primary key,member_id uuid,version int);`);
  await db.query('insert into edthon_events values($1,$2)',[event,'EdThon 2027']);
  for(const id of [owner,other]){await db.query("insert into edthon_entries values($1,$2,'Team','participation',now(),null)",[id,event]);await db.query("insert into edthon_members values($1,$1,$1,'Student',now())",[id]);}
  await db.query('insert into edthon_passport_issues values($1,$2,1),($3,$2,2)',[owner,owner,other]);
  const api=load('src/lib/edthon-career/credentials.ts',{'@/lib/db-server':{queryDb:db.query.bind(db)},'@/app/ed-thon/january':{eventId:event}});
  const own=await api.studentCredentials(owner);assert.equal(own.length,1);assert.equal(own[0].passportVersion,2);assert.equal(own[0].memberId,owner);
  await db.exec("update edthon_entries set team_name='EdWorld QA launch check 20261222'");assert.equal((await api.studentCredentials(owner)).length,0);
  await db.exec("update edthon_entries set team_name='Team'");
  await db.exec('update edthon_entries set refunded_at=now()');assert.equal((await api.studentCredentials(owner)).length,0);
 }finally{await db.close();}
});
test('sharing preserves recorded contribution without invented scores and never shares a private download URL',()=>{
 const api=load('src/lib/edthon-career/sharing.ts');const url='https://www.edworld.co.in/ed-thon/passports/'+'a'.repeat(64);
 const caption=api.passportCaption({event:'EdThon 2027',team:'Team',contribution:{role:'Testing',work:'Tested keyboard navigation'}},url);
 assert.match(caption,/Tested keyboard navigation/);assert.match(caption,/Testing/);assert(!caption.includes('winner'));assert(!caption.includes('score'));
 assert.equal(new URL(api.linkedInShareUrl(url)).searchParams.get('url'),url);
 for(const privateUrl of ['https://www.edworld.co.in/api/edthon/certificate?member=private','javascript:alert(1)','https://evil.example/'])assert.equal(api.linkedInShareUrl(privateUrl),'https://www.linkedin.com/feed/');
 assert(!api.certificateCaption('EdThon 2027','participation').includes('winner'));
});
test('student uploads cannot grant EdWorld verified status',async()=>{
 let inserted;
 const certificate={insert(data){inserted=data;return{select(){return{single:async()=>({data:{id:'upload'},error:null})};}}}};
 const api=load('src/app/api/student-record/certificates/route.ts',{'next/server':{NextResponse:{json:(data,options)=>Response.json(data,options)}},'@/lib/supabase':{supabase:{from:()=>certificate}},'@/lib/otp-service':{validateSession:()=>({valid:false})},'@/lib/supabase/server':{createClient:()=>({auth:{getUser:async()=>({data:{user:{id:'student'}}})}})}});
 const result=await api.POST({json:async()=>({title:'Fake verified claim',issuer:'EdWorld',source:'edworld_issued'}),cookies:{get:()=>undefined}});
 assert.equal(result.status,200);assert.equal(inserted.is_verified,false);assert.equal(inserted.verified_by,null);assert.equal(inserted.source,'upload');
});
test('normal profile view exposes EdThon credentials without opening the editor',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const empty=()=>null,children=({children})=>children;
 const modules={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'next/image':empty,'next/link':({children,href})=>React.createElement('a',{href},children),'lucide-react':new Proxy({},{get:()=>empty}),
  '@/lib/auth-context':{useAuth:()=>({user:{uid:'student',name:'Student',email:'student@example.test'},profile:{name:'Student',skills:[]},role:'student',updateUserProfile:async()=>{}})},
  '@/lib/supabase':{supabase:{}},'@/lib/audit-logger':{recordAuditLog:async()=>{}},'@/components/auth/AuthGuard':children,'@/components/profile/EdworldDigitalIdCard':empty,'@/components/ui/QrCodeView':{QrCodeView:empty},'@/lib/types':{},'@/lib/services/career-learning-os':{DOMAIN_CATALOG:[]},'@/components/career/CareerPathPicker':empty,
  '@/components/edthon/ProfileCredentials':()=>React.createElement('section',null,'EdThon credentials — owner-only downloads')};
 const out={};new Function('exports','require',ts.transpileModule(fs.readFileSync('src/app/profile/page.tsx','utf8'),{fileName:'profile.tsx',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(out,id=>{if(!(id in modules))throw Error(id);return modules[id];});
 const html=renderToStaticMarkup(React.createElement(out.default));assert(html.includes('EdThon credentials — owner-only downloads'));assert(html.includes('Edit Profile'));assert(!html.includes('Personal &amp; Professional Identity'));
});
