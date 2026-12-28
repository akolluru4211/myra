// Isolated PostgreSQL integration test. Auth, storage and Razorpay are deliberately stubbed.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const {PGlite}=require("@electric-sql/pglite");
const {createHmac}=require("node:crypto");
const root=process.cwd();
const ids=["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222","33333333-3333-4333-8333-333333333333","44444444-4444-4444-8444-444444444444"];
test("freelance request, assignment, payment, delivery and access controls",async()=>{
 const pg=new PGlite(); let actor=null;
 const objects=new Map();
 const query=async(sql,args=[])=>{const r=await pg.query(sql,args);return {rows:r.rows,rowCount:r.rows.length || r.affectedRows || 0};};
 const db={query,connect:async()=>({query,release(){}})};
 const bucket={
  async upload(key,bytes){objects.set(key,bytes);return {error:null};},
  async remove(keys){keys.forEach(k=>objects.delete(k));return {};},
  async download(key){return {data:objects.has(key)?new Blob([objects.get(key)]):null,error:null};}
 };
 const next={NextResponse:class extends Response {static json(body,init){return Response.json(body,init);}}};
 const modules={};
 function load(file){
  if(modules[file])return modules[file];
  const js=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};modules[file]=exports;
  const req=id=>{
   if(id==="next/server")return next;
   if(id==="next/headers")return {headers:()=>new Headers({host:"localhost"}),cookies:()=>({get:()=>undefined})};
   if(id==="@/lib/auth/verified-session")return {resolveVerifiedSession:async()=>actor?{userId:actor}:null};
   if(id==="@/lib/auth/admin-role")return load("src/lib/auth/admin-role.ts");
   if(id==="@/lib/otp-service")return {validateSession:()=>({valid:false})};
   if(id==="@/lib/db-server")return {getDbPool:()=>db};
   if(id==="@/lib/supabase/server")return {createClient:()=>({auth:{getUser:async()=>({data:{user:actor?{id:actor,email:actor+"@example.test",email_confirmed_at:"2026-01-01"}:null},error:null})}})};
   if(id==="@supabase/supabase-js")return {createClient:()=>({storage:{from:()=>bucket}})};
   if(id==="@/lib/freelance/server" || id==="./server")return load("src/lib/freelance/server.ts");
   if(id==="@/lib/freelance/payment")return load("src/lib/freelance/payment.ts");
   if(id==="@/lib/freelance/payment-events")return load("src/lib/freelance/payment-events.ts");
   if(id==="./payment")return load("src/lib/freelance/payment.ts");
   if(id==="@/lib/billing/edthon")return {syncEntry:async()=>{throw new Error('Unexpected EdThon payment');}};
   if(id==="@/lib/billing/settlement")return {recordCapturedPayment:async()=>{throw new Error('Freelance payment sent to subscription billing');},orderIdPattern:/^order_[A-Za-z0-9]+$/,paymentIdPattern:/^pay_[A-Za-z0-9]+$/};
   return require(id);
  };
  new Function("exports","require","module",js)(exports,req,{exports});return exports;
 }
 try{
  await pg.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text default 'test@example.invalid',email_confirmed_at timestamptz default now(),deleted_at timestamptz,banned_until timestamptz); create table public.profiles(id uuid primary key,role text,is_suspended boolean default false); create schema storage; create table storage.objects(bucket_id text); alter table storage.objects enable row level security; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);");
  await pg.exec(fs.readFileSync("supabase/migrations/20261217000002_freelance.sql","utf8"));
  await pg.exec(fs.readFileSync("supabase/migrations/20261217000005_payment_refunds.sql","utf8"));
  await pg.exec(fs.readFileSync("supabase/migrations/20261219000002_freelance_guidance.sql","utf8"));
  await pg.exec(fs.readFileSync("supabase/migrations/20261228000001_workspace_and_personal_agent.sql","utf8"));
  for(const id of ids)await query("insert into auth.users(id) values($1)",[id]);
  for(const id of ids)await query("insert into public.profiles(id,role) values($1,'STUDENT')",[id]);
  await query("update public.profiles set role='ADMIN' where id=$1",[ids[2]]);
  await query("insert into public.freelance_admins(user_id) values($1)",[ids[2]]);
  process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.test";process.env.SUPABASE_SERVICE_ROLE_KEY="test";
  process.env.RAZORPAY_KEY_ID="rzp_test_example";process.env.RAZORPAY_KEY_SECRET="testsecret";
  process.env.FREELANCE_RAZORPAY_WEBHOOK_SECRET="webhooksecret";process.env.FREELANCE_RAZORPAY_MODE="test";
  const api=load("src/app/api/freelance/route.ts"), files=load("src/app/api/freelance/files/route.ts"), payment=load("src/app/api/freelance/payment/route.ts"), webhook=load("src/app/api/freelance/webhook/route.ts");
  // Production profiles predate the optional suspension column. Auth bans still apply.
  await query('alter table public.profiles drop column is_suspended');
  const request=(body)=>new Request("http://localhost/api/freelance",{method:"POST",headers:{origin:"http://localhost",host:"localhost","content-type":"application/json"},body:JSON.stringify(body)});
  async function post(handler,body,status=200){const r=await handler.POST(request(body));const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
  await post(api,{action:"profile",name:"X"},401);
  for(const id of ids){actor=id;await post(api,{action:"profile",name:"Member "+id[0],intro:"A student",skills:["design"],availability:"available",adult:true,conduct:true});}
  await query('alter table public.profiles add column age_band text');
  await query('alter table public.profiles add column email text, add column is_admin boolean default false');
  actor=ids[2];
  const verifiedAdmin=await load('src/lib/auth/server-auth.ts').resolveAuthenticatedUser({headers:new Headers(),cookies:{get:()=>undefined}});
  assert.equal(verifiedAdmin.role,'ADMIN'); // Missing optional is_teacher must not discard the server role.
  await query("update public.profiles set age_band='16-18' where id=$1",[ids[3]]);
  actor=ids[3];await post(api,{action:'profile',name:'Minor',adult:true},403);
  await post(api,{action:'mentor_apply',experience:'I have experience tutoring and reviewing student projects.'},403);
  await query('update public.profiles set age_band=null where id=$1',[ids[3]]);
  actor=ids[0];await post(api,{action:"settings",feeBps:1000},403);
  const guidance=load("src/app/api/freelance/guidance/route.ts");
  async function guide(body,status=200){const r=await guidance.POST(request(body));assert.equal(r.status,status,await r.clone().text());return r.json();}
  await guide({action:"draft",content:{title:"Draft design"}});
  assert.equal((await (await guidance.GET()).json()).draft.title,"Draft design");
  await guide({action:"package",title:"Not allowed"},403);
  actor=ids[2];
  await guide({action:"package",title:"Landing page",category:"web",inclusions:"One page",exclusions:"Hosting",prerequisites:"Brand assets",price:10000,days:7,revisions:2,active:true});
  actor=ids[0];assert.equal((await (await guidance.GET()).json()).packages.length,1);
  const brief={action:"create",requestKey:crypto.randomUUID(),title:"Design brief",description:"Create a responsive website design and source files.",category:"design",deliverables:"Responsive source design and PDF.",budget:10000,deadline:"2099-01-01",revisions:1};
  const {id}=await post(api,brief);assert.equal((await post(api,brief)).id,id);
  assert.equal((await query('select count(*)::int n from freelance_projects')).rows[0].n,1);
  const act=(action,extra={})=>post(api,{action,projectId:id,...extra});
  actor=ids[2];await act("review");await act("approve",{summary:"Design a responsive website and deliver the design source."});
  actor=ids[3];
  const listing=await (await api.GET()).json();
  assert.equal(listing.projects.length,1);
  assert.equal(listing.files.length,0);
  await query("update public.profiles set age_band='16-18' where id=$1",[ids[3]]);
  await post(api,{action:'apply',projectId:id,message:'I would like to apply.'},403);
  await query('update public.profiles set age_band=null where id=$1',[ids[3]]);
  actor=ids[1];
  const eligibleListing=await (await api.GET()).json();assert.equal(eligibleListing.projects[0].description,"Design a responsive website and deliver the design source.");
  const freeFeedback=await post(api,{action:"application_feedback",projectId:id,message:"I have relevant design experience."});assert.equal(freeFeedback.checks.length,3);
  const feedback=await post(api,{action:"application_feedback",projectId:id,message:"I designed a student website and am available next week."});
  assert.equal(feedback.checks.length,3);
  await act("apply",{message:"I have relevant design experience."});
  actor=ids[3];await post(api,{action:"comment",projectId:id,body:"Not a participant"},403);
  actor=ids[2];await act("assign",{userId:ids[1]});
  const originalFetch=global.fetch;
  global.fetch=async(url,options)=>{
    if(String(url).endsWith("/orders")){const b=JSON.parse(options.body);return Response.json({id:"order_test123",amount:b.amount,currency:"INR"});}
    if(String(url).endsWith("/payments/pay_test123"))return Response.json({id:"pay_test123",order_id:"order_test123",status:"captured",currency:"INR",amount:10000,amount_refunded:0});
    throw new Error("Unexpected provider call");
  };
  try{
   actor=ids[0];const order=await post(payment,{action:"order",projectId:id});assert.equal(order.mode,"test");assert.equal(order.amount,10000);
   await post(payment,{action:"verify",projectId:id,orderId:order.orderId,paymentId:"pay_test123",signature:"0".repeat(64)},403);
   const signature=createHmac("sha256","testsecret").update("order_test123|pay_test123").digest("hex");
   await post(payment,{action:"verify",projectId:id,orderId:order.orderId,paymentId:"pay_test123",signature});
   // The existing signed billing webhook also routes EdGig capture events safely.
   process.env.RAZORPAY_WEBHOOK_SECRET='shared-webhook';
   const shared=load('src/app/api/billing/webhook/route.ts');
   const capture=JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_test123',order_id:order.orderId}}}});
   const sharedRequest=sig=>new Request('http://localhost/api/billing/webhook',{method:'POST',headers:{'x-razorpay-signature':sig},body:capture});
   assert.equal((await shared.POST(sharedRequest('0'.repeat(64)))).status,400);
   const sharedResponse=await shared.POST(sharedRequest(createHmac('sha256','shared-webhook').update(capture).digest('hex')));
   assert.equal(sharedResponse.status,200);assert.equal((await sharedResponse.json()).freelance,true);
   actor=ids[1];await act("start");
   async function upload(){
    const f=new FormData();f.set("projectId",id);f.set("file",new Blob(["%PDF-1.4 test"],{type:"application/pdf"}),"delivery.pdf");
    const r=await files.POST(new Request("http://localhost/api/freelance/files",{method:"POST",headers:{origin:"http://localhost",host:"localhost"},body:f}));
    assert.equal(r.status,200,await r.clone().text());return (await r.json()).id;
   }
   const file=await upload();await act("deliver",{body:"First delivery for review."});
   actor=ids[0];await act("revision",{body:"Please revise the layout."});
   actor=ids[1];await post(api,{action:"deliver",projectId:id,body:"No new file yet."},400);
   await upload();await act("deliver",{body:"Updated delivery with revisions."});
   actor=ids[3];const denied=await files.GET({nextUrl:new URL("http://localhost/api/freelance/files?id="+file)});assert.equal(denied.status,404);
   actor=ids[0];const download=await files.GET({nextUrl:new URL("http://localhost/api/freelance/files?id="+file)});assert.equal(download.status,200);
   await act("complete");await act("review_project",{rating:5,body:"Clear and timely delivery."});
   const guidePost=async(body,status=200)=>{const r=await guidance.POST(request(body));assert.equal(r.status,status,await r.clone().text());};
   await guidePost({action:"portfolio_consent",projectId:id,allow:true});
   actor=ids[1];await guidePost({action:"portfolio_consent",projectId:id,allow:false},403);
   actor=ids[0];
   actor=ids[2];await act("payout",{reference:"external-test-123"});
   const state=(await query("select status,client_payment,payout_status,revisions_used from public.freelance_projects where id=$1",[id])).rows[0];
   assert.deepEqual(state,{status:"completed",client_payment:"paid",payout_status:"paid",revisions_used:1});
   const raw=JSON.stringify({event:"payment.captured",payload:{payment:{entity:{id:"pay_test123",order_id:"order_test123"}}}});
   const sig=createHmac("sha256","webhooksecret").update(raw).digest("hex");
   const hook=await webhook.POST(new Request("http://localhost/api/freelance/webhook",{method:"POST",headers:{"x-razorpay-signature":sig},body:raw}));
   assert.equal(hook.status,200);
   const refund=async(id,amount)=>{
    const body=JSON.stringify({event:"refund.processed",payload:{refund:{entity:{id,payment_id:"pay_test123",amount}}}});
    return webhook.POST(new Request("http://localhost/api/freelance/webhook",{method:"POST",headers:{"x-razorpay-signature":createHmac("sha256","webhooksecret").update(body).digest("hex")},body}));
   };
   assert.equal((await refund("rfnd_one",5000)).status,200);
   assert.equal((await refund("rfnd_one",5000)).status,200);
   assert.equal((await query("select client_payment from public.freelance_projects where id=$1",[id])).rows[0].client_payment,"paid");
   assert.equal((await refund("rfnd_two",5000)).status,200);
   assert.equal((await query("select client_payment from public.freelance_projects where id=$1",[id])).rows[0].client_payment,"refunded");
   const invalid=await webhook.POST(new Request("http://localhost/api/freelance/webhook",{method:"POST",headers:{"x-razorpay-signature":"0".repeat(64)},body:raw}));
   assert.equal(invalid.status,400);
  }finally{global.fetch=originalFetch;}
 }finally{await pg.close();}
});
