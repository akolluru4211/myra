import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { hasAdminRole } from "@/lib/auth/admin-role";
import { getDbPool,queryDb } from "@/lib/db-server";
import { defaultRubric,contribution,score,text,publicSnapshot } from "./rules";
import { problemLabel } from "@/app/ed-thon/briefs";
export type Actor={id:string;admin:boolean};
type Db={query:(sql:string,args?:any[])=>Promise<any>};
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
export async function actor():Promise<Actor|null>{
 const s=await resolveVerifiedSession(cookies().get("edworld_session")?.value);if(!s)return null;
 const {rows:[p]}=await queryDb(`select p.role from public.profiles p join auth.users a on a.id=p.id where p.id=$1 and a.deleted_at is null and (a.banned_until is null or a.banned_until<now()) and coalesce(to_jsonb(p)->>'is_suspended','false')='false'`,[s.userId]);
 return p?{id:s.userId,admin:hasAdminRole(p.role)}:null;
}
async function entry(db:Db,id:string){const {rows:[e]}=await db.query(`select r.*,e.ends_at,e.title,e.starts_at from public.edthon_entries r join public.edthon_events e on e.id=r.event_id where r.id=$1 and r.refunded_at is null for update of r`,[id]);if(!e)throw Error("Submission not found");return e;}
async function member(db:Db,id:string){const {rows:[m]}=await db.query("select * from public.edthon_members where id=$1 and verified_at is not null",[id]);if(!m)throw Error("Verified member not found");return m;}
async function assigned(db:Db,a:Actor,e:any){
 if(e.user_id===a.id || (await db.query("select 1 from public.edthon_members where entry_id=$1 and user_id=$2",[e.id,a.id])).rows.length)throw Error("You cannot review your own team");
 if(!(await db.query("select 1 from public.edthon_review_assignments where entry_id=$1 and reviewer_id=$2",[e.id,a.id])).rows.length)throw Error("Reviewer assignment required");
}
export const projectVersion=(e:any)=>hash(JSON.stringify([e.deck_version,e.project_url,e.submitted_at]));
async function version(db:Db,e:any,memberId:string|null){if(!memberId)return projectVersion(e);const {rows:[c]}=await db.query("select version,confirmed_at from public.edthon_contribution_records where member_id=$1",[memberId]);if(!c?.confirmed_at)throw Error("Student must confirm the contribution first");return String(c.version);}
async function buildSnapshot(db:Db,m:any,e:any){
 const {rows:[c]}=await db.query("select * from public.edthon_contribution_records where member_id=$1",[m.id]);
 const {rows:[notes]}=await db.query("select * from public.edthon_passport_notes where member_id=$1",[m.id]);
 const {rows:feedback}=await db.query(`select r.content,r.reviewed_at,r.share_reviewer_name,b.version as rubric_version,p.name as reviewer from public.edthon_career_reviews r join public.edthon_rubrics b on b.id=r.rubric_id left join public.profiles p on p.id=r.reviewer_id where r.member_id=$1 and r.state='published' and r.invalidated_at is null`,[m.id]);
 return {name:m.full_name,institution:m.institution,course:notes?.course||"",event:e.title,dates:[e.starts_at,e.ends_at],problem:problemLabel(e.problem_id),team:e.team_name,
 project:e.project_url,projectSummary:notes?.summary||"",contribution:c?.confirmed_at?{...c.content,label:"Student confirmed",version:c.version}:null,
 feedback:feedback.map((f:any)=>({strengths:f.content.strengths,improvement:f.content.improvement,next:f.content.next,evidence:f.content.evidence,reviewedAt:f.reviewed_at,rubricVersion:f.rubric_version,reviewer:f.share_reviewer_name?f.reviewer:"Assigned reviewer",label:"Reviewer reviewed"})),
 result:e.final_result?{label:"EdWorld confirmed",recognition:e.final_result}:null,
 summary:notes?.summary||"",resumeBullet:notes?.resume_bullet||"",nextStep:notes?.next_step||""};
}
export async function act(a:Actor,op:string,input:Record<string,any>){
 const db=await getDbPool().connect();try{await db.query("begin");let result:any={};
 if(op==='rubric'){
  if(!a.admin||!input.confirm)throw Error("Explicit organiser confirmation required");
  await db.query("select id from public.edthon_events where id=$1 for update",[input.event]);
  if((await db.query("select 1 from public.edthon_rubrics where event_id=$1 and published_at is not null",[input.event])).rows.length)throw Error("Published criteria already exist and cannot be replaced");
  await db.query("insert into public.edthon_rubrics(event_id,version,criteria,published_at,created_by) values($1,1,$2,now(),$3)",[input.event,JSON.stringify(defaultRubric),a.id]);
 }else if(op==='assign'){
  if(!a.admin)throw Error("Organiser required");const e=await entry(db,input.entry);
  const {rows:[reviewer]}=await db.query(`select p.id from public.profiles p join auth.users u on u.id=p.id where lower(u.email)=lower($1) and u.deleted_at is null and (u.banned_until is null or u.banned_until<now()) and coalesce(to_jsonb(p)->>'is_suspended','false')='false'`,[text(input.email,254)]);
  if(!reviewer)throw Error("Active reviewer account not found");
  if((await db.query("select 1 from public.edthon_members where entry_id=$1 and user_id=$2",[e.id,reviewer.id])).rows.length || e.user_id===reviewer.id)throw Error("Reviewer cannot belong to the team");
  await db.query("insert into public.edthon_review_assignments(entry_id,reviewer_id,assigned_by) values($1,$2,$3) on conflict do nothing",[e.id,reviewer.id,a.id]);
 }else if(op==='contribution'){
  const m=await member(db,input.member),e=await entry(db,m.entry_id);const own=m.user_id===a.id;
  if(!own && e.user_id!==a.id)throw Error("Member or team lead required");
  const {rows:[old]}=await db.query("select * from public.edthon_contribution_records where member_id=$1 for update",[m.id]);
  if(!own && old?.confirmed_at)throw Error("Only the student can change confirmed work");
  const correction=(await db.query("select 1 from public.edthon_career_reviews where member_id=$1 and state='published' and (invalidated_at is null or $2::boolean) and content->>'decision'='corrections'",[m.id,!old?.confirmed_at])).rows.length;
  if((!e.ends_at||new Date(e.ends_at).getTime()<=Date.now()) && !correction)throw Error("Contribution window closed");
  if(!e.submitted_at)throw Error("Submit the project first");
  const content=contribution(input);if(input.confirm && !own)throw Error("Only the student can confirm");
  const v=(old?.version||0)+1;
  await db.query(`insert into public.edthon_contribution_records(member_id,content,version,entered_by,confirmed_at) values($1,$2,$3,$4,$5) on conflict(member_id) do update set content=excluded.content,version=excluded.version,entered_by=excluded.entered_by,confirmed_at=excluded.confirmed_at,updated_at=now()`,[m.id,JSON.stringify(content),v,a.id,own&&input.confirm?new Date():null]);
  await db.query("insert into public.edthon_contribution_history(member_id,version,content,entered_by,confirmed_at) select member_id,version,content,entered_by,confirmed_at from public.edthon_contribution_records where member_id=$1",[m.id]);
 }else if(op==='review'){
  const e=await entry(db,input.entry);await assigned(db,a,e);if(!e.submitted_at)throw Error("Project submission required");
  const memberId=input.member||null;if(memberId && (await member(db,memberId)).entry_id!==e.id)throw Error("Wrong team");
  const {rows:[rubric]}=await db.query("select * from public.edthon_rubrics where event_id=$1 and published_at is not null",[e.event_id]);if(!rubric)throw Error("Organiser must publish criteria first");
  const v=await version(db,e,memberId);
  if(input.expectedVersion!==v)throw Error("Evidence changed; reload before reviewing");
  const content={scores:input.scores||{},strengths:text(input.strengths),improvement:text(input.improvement),next:text(input.next),internal:text(input.internal),evidence:text(input.evidence),reviewerNameAllowed:!!input.allowName,decision:input.decision==='corrections'?'corrections':'reviewed'};
  const state=input.submit?'submitted':'draft';
  if(state==='submitted'){if(!memberId)score(rubric.criteria,content.scores);if(!content.strengths||!content.improvement||!content.next||!content.evidence)throw Error("Complete feedback and identify evidence reviewed");}
  let {rows:[old]}=await db.query("select id,state,invalidated_at from public.edthon_career_reviews where entry_id=$1 and member_id is not distinct from $2::uuid and reviewer_id=$3 order by reviewed_at desc nulls first limit 1 for update",[e.id,memberId,a.id]);
  if(old?.state==='published' && old.invalidated_at)old=null;
  if(old?.state==='published')throw Error("Published review is immutable; record corrections through a new contribution version");
  if(old)await db.query("update public.edthon_career_reviews set content=$1,state=$2,evidence_version=$3,reviewed_at=$4,invalidated_at=null where id=$5",[JSON.stringify(content),state,v,input.submit?new Date():null,old.id]);
  else await db.query("insert into public.edthon_career_reviews(entry_id,member_id,reviewer_id,rubric_id,evidence_version,content,state,reviewed_at) values($1,$2,$3,$4,$5,$6,$7,$8)",[e.id,memberId,a.id,rubric.id,v,JSON.stringify(content),state,input.submit?new Date():null]);
 }else if(op==='publish'){
  if(!a.admin||!input.confirm)throw Error("Explicit organiser publication required");
  const {rows:[r]}=await db.query("select * from public.edthon_career_reviews where id=$1 for update",[input.review]);if(!r)throw Error("Review not found");
  const e=await entry(db,r.entry_id);
  if(r.state==='published'){result={alreadyPublished:true};}else{
   if(r.state!=='submitted'||r.invalidated_at||r.evidence_version!==await version(db,e,r.member_id))throw Error("Review is incomplete or evidence changed");
   await db.query("update public.edthon_career_reviews set state='published',published_at=now(),published_by=$2,share_reviewer_name=$3 where id=$1",[r.id,a.id,!!input.shareReviewer && r.content.reviewerNameAllowed===true]);
  }
 }else if(op==='notes'){
  const m=await member(db,input.member);if(m.user_id!==a.id)throw Error("Student ownership required");
  await db.query("insert into public.edthon_passport_notes(member_id,summary,resume_bullet,next_step,course) values($1,$2,$3,$4,$5) on conflict(member_id) do update set summary=excluded.summary,resume_bullet=excluded.resume_bullet,next_step=excluded.next_step,course=excluded.course",[m.id,text(input.summary),text(input.resume,1000),text(input.next,1000),text(input.course,200)]);
 }else if(op==='issue'){
  if(!a.admin||!input.confirm)throw Error("Explicit organiser issuance required");const m=await member(db,input.member),e=await entry(db,m.entry_id);
  if(!e.final_result||!e.decided_at)throw Error("Confirm participation through the existing results workflow first");
  const snapshot=await buildSnapshot(db,m,e);if(!snapshot.contribution)throw Error("Student-confirmed contribution required");
  const fingerprint=hash(JSON.stringify(snapshot));const {rows:[existing]}=await db.query("select id from public.edthon_passport_issues where member_id=$1 and fingerprint=$2",[m.id,fingerprint]);
  if(existing)result=existing;else{const {rows:[v]}=await db.query("select coalesce(max(version),0)+1 as v from public.edthon_passport_issues where member_id=$1",[m.id]);const issuedAt=new Date().toISOString();const passportId='EDTHON-'+m.id;
   const {rows:[created]}=await db.query("insert into public.edthon_passport_issues(member_id,version,snapshot,fingerprint,issued_by) values($1,$2,$3,$4,$5) returning id",[m.id,v.v,JSON.stringify(publicSnapshot({...snapshot,passportId,version:v.v,issuedAt})),fingerprint,a.id]);result=created;}
 }else if(op==='share'||op==='revoke'){
  const m=await member(db,input.member);if(m.user_id!==a.id)throw Error("Student ownership required");const e=await entry(db,m.entry_id);
  await db.query("update public.edthon_passport_shares set revoked_at=now() where issue_id in (select id from public.edthon_passport_issues where member_id=$1) and revoked_at is null",[m.id]);
  if(op==='share'){
   if(!input.confirm)throw Error("Confirm public sharing first");const {rows:[issue]}=await db.query("select * from public.edthon_passport_issues where member_id=$1 order by version desc limit 1",[m.id]);if(!issue||!e.final_result)throw Error("Issued passport required");
   const token=randomBytes(32).toString('hex');await db.query("insert into public.edthon_passport_shares(token_hash,issue_id) values($1,$2)",[hash(token),issue.id]);result={token};
  }
 }else throw Error("Unknown action");
 await db.query("commit");return result;
 }catch(e){await db.query("rollback");throw e;}finally{db.release();}
}
export async function publicPassport(token:string){
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const {rows:[row]}=await queryDb(`select i.snapshot from public.edthon_passport_shares s join public.edthon_passport_issues i on i.id=s.issue_id join public.edthon_members m on m.id=i.member_id join auth.users u on u.id=m.user_id join public.profiles p on p.id=u.id where coalesce(to_jsonb(p)->>'is_suspended','false')='false' and s.token_hash=$1 and s.revoked_at is null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())`,[hash(token)]);
 return row?publicSnapshot(row.snapshot):null;
}
