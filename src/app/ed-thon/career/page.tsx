import Link from 'next/link';
import {redirect} from 'next/navigation';
import {actor,publicPassport} from '@/lib/edthon-career/service';
import {studentData} from '@/lib/edthon-career/read';
import {runForm} from '@/lib/edthon-career/forms';
import {guidance,score} from '@/lib/edthon-career/rules';
import CareerSnapshot from '@/components/edthon/CareerSnapshot';
import LinkedInShare from '@/components/edthon/LinkedInShare';
import {passportCaption} from '@/lib/edthon-career/sharing';
import styles from './career.module.css';
export const dynamic='force-dynamic';
export default async function Career({searchParams}:{searchParams:{status?:string;share?:string}}){
 async function save(form:FormData){'use server';let token;try{token=(await runForm(form)).token;}catch{redirect('/ed-thon/career?status=error');}redirect('/ed-thon/career?status=saved'+(token?'&share='+token:''));}
 const a=await actor();if(!a)redirect('/login?redirectUrl=%2Fed-thon%2Fcareer');
 let data;try{data=await studentData(a);}catch{return <main className="p-6"><h1>EdThon contributions</h1><p>This optional workspace is temporarily unavailable. Your registration and submissions are unchanged.</p><Link href="/ed-thon/2027">Back to EdThon</Link></main>;}
 const {members,own,rubric,feedback,issues}=data;
 let sharedUrl:string|undefined;
 if(searchParams.share&&/^[a-f0-9]{64}$/.test(searchParams.share)&&issues.length){
  try{const shared=await publicPassport(searchParams.share);if(shared?.passportId===issues[0].snapshot.passportId&&shared?.version===issues[0].snapshot.version)sharedUrl='https://www.edworld.co.in/ed-thon/passports/'+searchParams.share;}catch{/* Keep private sharing available when lookup fails. */}
 }
 const box='block w-full rounded border border-border bg-card text-foreground p-3';
 return <main className={styles.workspace}><Link href="/ed-thon/2027#registration">← EdThon registration and submission</Link><h1>My contribution and Career Passport</h1>
 <p>Submit project → Confirm my contribution → Receive feedback → Preview passport → Download or optionally share.</p>
 {searchParams.status && <p role="status">{searchParams.status==='saved'?'Saved.':'Could not save. Check the submission window, required fields, described HTTPS evidence links and your permissions.'}</p>}
 <section><h2 className="text-xl font-bold">Judging criteria</h2>{!rubric?<p>No judging rubric has been published for this event yet.</p>:<><p>Rubric version {rubric.version}. Scores assess the team project; individual reviews are separate.</p><ul>{rubric.criteria.map((c:any)=><li key={c.key}>{c.label}: {c.weight}%</li>)}</ul><p>{guidance.map((g,i)=>`${i} = ${g}`).join(' · ')}</p><p>Total = sum((criterion score / 5) × criterion weight), out of 100.</p></>}</section>
 {!members.length && <p>Confirm your EdThon invitation to use this workspace.</p>}
 {members.map(m=><section key={m.id} className="border-t py-5 space-y-3"><h2 className="font-bold text-xl">{m.full_name} · {m.team_name}</h2><p>{m.confirmed_at?'Student confirmed':m.content?(m.entered_by===m.user_id?'Student submitted — not confirmed':'Lead-entered draft — student confirmation required'):'Not recorded'}. Revision {m.version||0}.</p>
 <form action={save} className="space-y-3"><input type="hidden" name="op" value="contribution"/><input type="hidden" name="member" value={m.id}/>
 {[['role','My role',100],['work','Specific work completed',3000],['skills','Skills used and evidence supporting each skill',1500],['reflection','Learning reflection',1500]].map(([key,label,max])=><label key={key} className="block">{label}<textarea name={String(key)} required={key!=='reflection'} maxLength={Number(max)} defaultValue={m.content?.[key]||''} className={box}/></label>)}
 <label className="block">Evidence: one HTTPS URL | short description per line<textarea name="evidenceLinks" required rows={4} maxLength={28000} defaultValue={m.content?.evidence?.map((e:any)=>e.url+' | '+e.description).join('\n')||''} className={box}/></label>
 {m.user_id===a.id?<label className="block"><input name="confirm" type="checkbox"/> I confirm this record accurately describes my contribution.</label>:<p>You may draft this member’s contribution. Only they can confirm it.</p>}
 <button className={styles.primary}>Save contribution</button></form>
 <details><summary>About contribution revisions</summary><p>Edits are retained privately. Changing confirmed evidence invalidates its review. Issued passport versions remain unchanged.</p></details>
 </section>)}
 {own && <><section className="border-t py-4"><h2 className="font-bold text-xl">Published feedback</h2>{!feedback.length?<p>Not reviewed. Draft and unpublished feedback is private.</p>:feedback.map((f:any,i:number)=><article key={i} className="py-3"><h3>{f.member_id?'My individual contribution':'Team project'}</h3><p>Reviewer reviewed · {f.reviewer} · {f.reviewed_at?.toISOString?.()||String(f.reviewed_at)}</p><p>Evidence checked: {f.evidence}</p><p>Strengths: {f.strengths}</p><p>Priority improvement: {f.improvement}</p><p>Next step: {f.next}</p><p>{f.decision==='corrections'?'Corrections requested':'Reviewed'}</p>{!f.member_id&&rubric&&<p>Project score: {score(rubric.criteria,f.scores)}/100</p>}</article>)}</section>
 <section><h2 className="font-bold text-xl">Draft passport preview</h2><p>{own.full_name} · {own.team_name}. Contribution: {own.confirmed_at?'Student confirmed':'Student submitted — not confirmed'}. Recognition: {own.final_result||'Not yet confirmed by EdWorld'}.</p><p>A draft is not an issued passport. An organiser can issue one after participation is confirmed and your individual contribution is confirmed.</p>
 <form action={save} className="space-y-3"><input type="hidden" name="op" value="notes"/><input type="hidden" name="member" value={own.id}/>{[['course','Optional course',200],['summary','Portfolio/project summary',3000],['resume','Resume bullet',1000],['next','Next learning step',1000]].map(([key,label,max])=><label className="block" key={key}>{label}<textarea name={String(key)} maxLength={Number(max)} defaultValue={own[key==='resume'?'resume_bullet':key==='next'?'next_step':key]||''} className={box}/></label>)}<p>Use recorded facts only. Do not invent skills, metrics or deployment claims.</p><button className="rounded border px-4 py-3">Save career notes</button></form></section>
 <section><h2 className="font-bold text-xl">Issued passports</h2>{!issues.length?<p>Not issued. No passport download is available yet.</p>:issues.map((issue:any)=><details key={issue.id}><summary>Version {issue.version} · {String(issue.issued_at)}</summary><CareerSnapshot data={issue.snapshot}/><a className="underline" href={'/api/edthon/career?issue='+issue.id+(searchParams.share?'&share='+encodeURIComponent(searchParams.share):'')}>Download Career Passport PDF</a></details>)}</section>
 {!!issues.length&&<section><h2 className="font-bold">Optional public sharing</h2><p>Disabled by default. Sharing publishes your issued project record and published individual feedback. Contact details and private notes are excluded.</p><form action={save}><input type="hidden" name="op" value="share"/><input type="hidden" name="member" value={own.id}/><label><input type="checkbox" name="confirm" required/> I agree to share my latest issued passport publicly.</label><button className="block border px-4 py-3">Create new public link</button></form><form action={save}><input type="hidden" name="op" value="revoke"/><input type="hidden" name="member" value={own.id}/><button className="border px-4 py-3">Revoke all my public links</button></form>{searchParams.share&&/^[a-f0-9]{64}$/.test(searchParams.share)&&<><a className="underline break-all" href={'/ed-thon/passports/'+searchParams.share}>Open shared passport and QR code</a><p>Copy this link now. It is shown only when generated. A new link revokes the old one.</p></>}</section>}
 {!!issues.length&&<section><h2>Tell your project story</h2><p>Use your own contribution in your post. To include a public verification link, enable optional sharing above first.</p><LinkedInShare caption={passportCaption(issues[0].snapshot,sharedUrl)} publicUrl={sharedUrl}/></section>}
 <nav className="flex flex-wrap gap-5"><Link href="/profile">My certificates &amp; profile</Link><Link href="/career/evidence">Career Evidence</Link><Link href="/resumes">Resume Studio</Link><Link href="/interviews">Interview practice</Link><Link href="/ed-thon/reviews">Assigned reviewer workspace</Link></nav></>}
 </main>;
}
