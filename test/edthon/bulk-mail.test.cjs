const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
function load(file,deps){const api={};new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(api,id=>deps[id]||require(id));return api;}
test('EdThon bulk email rejects unauthorized callers, keeps recipients private and reports provider failures',async()=>{
 let admin=false,sends=[];
 const api=load('src/app/api/admin/bulk-mail/route.ts',{
  '@/lib/supabase':{supabase:{from:()=>({insert:async()=>({})})}},
  '@/lib/auth/workspace':{workspace:async()=>admin?{id:'admin'}:null},
  '@/lib/edthon-mail':{edthonSender:'EdThon <ed-thon@edworld.co.in>',edthonReply:'ed-thon@edworld.co.in'},
  '@/lib/db-server':{queryDb:async()=>({rows:[{email:'one@example.com'},{email:'two@example.com'},{email:'ONE@example.com'}]})},
  '@/lib/email-templates':{renderBrandedEmailHtml:()=>'<p>hello</p>'},
  '@/lib/email-service':{PRIMARY_ADMIN_EMAIL:'office@edworld.co.in',sendEmailNotification:async payload=>{sends.push(payload);return {success:sends.length===1,error:'Provider rejected'};}}
 });
 const request=()=>new Request('https://www.edworld.co.in/api/admin/bulk-mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({audience:'edthon',eventId:'2e42bff1-4563-44de-859b-5ab001232027',subject:'Update',message:'Details'})});
 assert.equal((await api.POST(request())).status,403);assert.equal(sends.length,0);
 admin=true;const result=await (await api.POST(request())).json();
 assert.equal(sends.length,2);assert.ok(sends.every(p=>typeof p.to==='string'));
 assert.ok(sends.every(p=>p.from.includes('ed-thon@')&&p.replyTo==='ed-thon@edworld.co.in'));
 assert.equal(result.success,false);assert.equal(result.deliveredCount,1);
});
test('resume exports preserve user content and paginate long documents as selectable PDF text',async()=>{
 const api=load('src/lib/resume/resume-exporter.ts',{});
 const content={personalInfo:{fullName:'QA Student',email:'qa@example.com'},summary:'Engineering student',skills:['Python'],experience:[],education:[],projects:Array.from({length:45},(_,i)=>({name:'Project '+i,description:'Built a useful prototype.',bullets:['Verified contribution']}))};
 const pdf=api.exportResumeToPdfBuffer('Resume',content);
 assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
 const text=pdf.toString('latin1');assert.match(text,/QA Student/);assert.match(text,/Project 44/);assert.ok((text.match(/\/Type \/Page\b/g)||[]).length>1);
 assert.match(api.exportResumeToHtml('Resume',content),/Portfolio|Projects/);
});
