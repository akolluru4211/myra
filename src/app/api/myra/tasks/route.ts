import {NextRequest,NextResponse} from 'next/server';
import {requireStudioAuth,isValidUuid} from '@/lib/studio/studio-auth';
import {sameOrigin,jsonError,fail,str} from '@/lib/freelance/server';
import {queryDb} from '@/lib/db-server';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){try{
 const u=await requireStudioAuth(req);if(!u)fail(401,'Sign in to open your personal tasks.');
 const {rows}=await queryDb('select id,title,detail,area,due_date,completed_at from public.myra_personal_tasks where user_id=$1 and archived_at is null order by completed_at nulls first,due_date nulls last,created_at desc limit 200',[u.userId]);
 return NextResponse.json({tasks:rows},{headers:{'Cache-Control':'private, no-store'}});
}catch(e){return jsonError(e);}}
export async function POST(req:NextRequest){try{
 sameOrigin(req);const u=await requireStudioAuth(req);if(!u)fail(401,'Sign in to save your task.');
 const b=await req.json().catch(()=>fail(400,'Invalid request.'));if(!b||!['study','career','project','gig','personal'].includes(b.area)||!isValidUuid(b.requestKey))fail(400,'Choose a task area and try again.');
 const due=b.dueDate||null;if(due&&(typeof due!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due))fail(400,'Choose a valid date.');
 const {rows}=await queryDb(`insert into public.myra_personal_tasks(user_id,title,detail,area,due_date,request_key) values($1,$2,$3,$4,$5,$6)
 on conflict(user_id,request_key) do update set request_key=excluded.request_key returning id`,[u.userId,str(b.title,'task title',160),str(b.detail||'','task details',2000,0),b.area,due,b.requestKey]);
 return NextResponse.json({id:rows[0].id});
}catch(e){return jsonError(e);}}
export async function PATCH(req:NextRequest){try{
 sameOrigin(req);const u=await requireStudioAuth(req);if(!u)fail(401,'Sign in to update your task.');const b=await req.json().catch(()=>fail(400,'Invalid request.'));
 if(!b||!isValidUuid(b.id)||!['complete','reopen','archive'].includes(b.action))fail(400,'Choose a valid task action.');
 const {rows}=await queryDb(`update public.myra_personal_tasks set completed_at=case when $3='complete' then now() when $3='reopen' then null else completed_at end,
 archived_at=case when $3='archive' then now() else archived_at end where id=$1 and user_id=$2 and archived_at is null returning id`,[b.id,u.userId,b.action]);
 if(!rows.length)fail(404,'Task not found.');return NextResponse.json({ok:true});
}catch(e){return jsonError(e);}}
