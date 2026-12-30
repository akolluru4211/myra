import {queryDb} from '@/lib/db-server';
import {eventId} from '@/app/ed-thon/january';
import {Actor} from './service';
export async function studentData(a:Actor){
 const {rows:members}=await queryDb(`select m.*,r.team_name,r.project_url,r.id as entry_id,r.final_result,r.user_id as lead_id,r.submitted_at,r.team_contributions,c.content,c.version,c.confirmed_at,c.entered_by,n.summary,n.resume_bullet,n.next_step,n.course from public.edthon_members m join public.edthon_entries r on r.id=m.entry_id left join public.edthon_contribution_records c on c.member_id=m.id left join public.edthon_passport_notes n on n.member_id=m.id where m.event_id=$1 and r.refunded_at is null and coalesce(r.team_name,'') not in ('EdWorld QA launch check 20261222','QA Career Passport verification 20261227') and m.verified_at is not null and (m.user_id=$2 or r.user_id=$2) order by m.full_name`,[eventId,a.id]);
 for(const m of members){if(!m.content){const draft=m.team_contributions?.find((n:any)=>n.memberId===m.id);if(draft){m.content={role:draft.role,work:draft.remarks,skills:'',reflection:'',evidence:[]};m.entered_by=m.lead_id;}}}
 const own=members.find(m=>m.user_id===a.id);
 const {rows:rubrics}=await queryDb('select version,criteria from public.edthon_rubrics where event_id=$1 and published_at is not null',[eventId]);
 let feedback:any[]=[],issues:any[]=[];
 if(own){
  feedback=(await queryDb(`select member_id,content->'scores' as scores,content->>'strengths' as strengths,content->>'improvement' as improvement,content->>'next' as next,content->>'decision' as decision,content->>'evidence' as evidence,r.reviewed_at,r.rubric_id,case when r.share_reviewer_name then p.name else 'Assigned reviewer' end as reviewer from public.edthon_career_reviews r left join public.profiles p on p.id=r.reviewer_id where entry_id=$1 and (member_id is null or member_id=$2) and state='published' and invalidated_at is null`,[own.entry_id,own.id])).rows;
  issues=(await queryDb('select id,version,snapshot,issued_at from public.edthon_passport_issues where member_id=$1 order by version desc',[own.id])).rows;
 }
 return {members,own,rubric:rubrics[0]||null,feedback,issues};
}
export async function reviewerData(a:Actor){
 const {rows:entries}=await queryDb(`select r.id,r.event_id,r.team_name,r.project_url,r.submitted_at,r.deck_version,r.final_result from public.edthon_entries r where r.event_id=$1 and r.refunded_at is null and ($3::boolean or exists(select 1 from public.edthon_review_assignments x where x.entry_id=r.id and x.reviewer_id=$2)) order by r.registered_at desc`,[eventId,a.id,a.admin]);
 const ids=entries.map(e=>e.id);
 const {rows:members}=await queryDb(`select m.id,m.entry_id,m.full_name,c.content,c.version,c.confirmed_at from public.edthon_members m left join public.edthon_contribution_records c on c.member_id=m.id where m.entry_id=any($1::uuid[]) and m.verified_at is not null`,[ids]);
 const {rows:reviews}=await queryDb('select * from public.edthon_career_reviews where entry_id=any($1::uuid[]) and ($3::boolean or reviewer_id=$2) order by reviewed_at desc nulls first',[ids,a.id,a.admin]);
 const {rows:rubrics}=await queryDb('select * from public.edthon_rubrics where event_id=$1 and published_at is not null',[eventId]);
 return {entries,members,reviews,rubric:rubrics[0]||null};
}
