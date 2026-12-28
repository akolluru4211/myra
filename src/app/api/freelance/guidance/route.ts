import {NextRequest,NextResponse} from "next/server";
import {getDbPool} from "@/lib/db-server";
import {identity,sameOrigin,jsonError,fail,str,uuid,integer,transaction} from "@/lib/freelance/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const reply=(data:unknown)=>NextResponse.json(data,{headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{
  const u=await identity(),db=getDbPool();
  const [draft,packages,changes,previous]=await Promise.all([
   db.query("select content from public.freelance_drafts where user_id=$1",[u.id]),
   db.query("select * from public.freelance_packages where active or $1 order by title",[u.admin]),
   db.query("select s.* from public.freelance_scope_changes s join public.freelance_projects p on p.id=s.project_id where p.client_id=$1 or p.freelancer_id=$1 order by s.created_at desc",[u.id]),
   db.query("select id,title,description,deliverables,category_id,budget_paise,revision_limit from public.freelance_projects where client_id=$1 and status='completed' order by updated_at desc limit 20",[u.id])
  ]);
  return reply({draft:draft.rows[0]?.content||null,packages:packages.rows,changes:changes.rows,previous:previous.rows});
 }catch(e){return jsonError(e);}
}
export async function POST(req:NextRequest){
 try{
  sameOrigin(req);const u=await identity();
  if(Number(req.headers.get("content-length")||0)>16000) fail(413,"Request too large.");
  const b=await req.json().catch(()=>fail(400,"Invalid request."));
  if(!b||typeof b!=="object"||Array.isArray(b))fail(400,"Invalid request.");
  return reply(await transaction(async db=>{
   if(b.action==="draft"){
    if(b.clear===true){await db.query("delete from public.freelance_drafts where user_id=$1",[u.id]);return {ok:true};}
    const content:Record<string,string>={};
    for(const k of ["title","description","deliverables","category","budget","deadline","revisions"]){
     if(typeof b.content?.[k]==="string")content[k]=b.content[k].slice(0,k==="description"?6000:k==="deliverables"?4000:120);
    }
    await db.query("insert into public.freelance_drafts(user_id,content) values($1,$2) on conflict(user_id) do update set content=excluded.content,updated_at=now()",[u.id,JSON.stringify(content)]);
   }else if(b.action==="package"){
    if(!u.admin)fail(403,"Administrator access required.");
    const cat=str(b.category,"category",40);
    if(!(await db.query("select 1 from public.freelance_categories where id=$1 and active",[cat])).rowCount)fail(400,"Invalid category.");
    const id=b.id?uuid(b.id):null, vals=[str(b.title,"title",120),cat,str(b.inclusions,"inclusions",2000),str(b.exclusions,"exclusions",2000),str(b.prerequisites,"prerequisites",2000),integer(b.price,"price",100,100000000),integer(b.days,"days",1,365),integer(b.revisions,"revisions",0,10),b.active===true];
    if(id){
     const r=await db.query("update public.freelance_packages set title=$2,category_id=$3,inclusions=$4,exclusions=$5,prerequisites=$6,price_paise=$7,delivery_days=$8,revisions=$9,active=$10 where id=$1 returning id",[id,...vals]);
     if(!r.rowCount)fail(404,"Package not found.");
    }else await db.query("insert into public.freelance_packages(title,category_id,inclusions,exclusions,prerequisites,price_paise,delivery_days,revisions,active) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",vals);
    await db.query("insert into public.freelance_admin_audit(actor_id,action) values($1,'freelance:package')",[u.id]);
   }else if(b.action==="propose_scope" || b.action==="decide_scope" || b.action==="portfolio_consent"){
    const project=uuid(b.projectId);
    const p=(await db.query("select * from public.freelance_projects where id=$1 for update",[project])).rows[0];
    if(!p || ![p.client_id,p.freelancer_id].includes(u.id))fail(403,"Project participant access required.");
    if(b.action==="portfolio_consent"){
     if(p.client_id!==u.id || p.status!=="completed")fail(403,"Only the client may authorize completed work.");
     await db.query("update public.freelance_projects set portfolio_consent=$2 where id=$1",[project,b.allow===true]);
    }else if(b.action==="propose_scope"){
     if(!["assigned","in progress","revision requested"].includes(p.status))fail(409,"Project is not active.");
     await db.query("insert into public.freelance_scope_changes(project_id,proposed_by,body) values($1,$2,$3)",[project,u.id,str(b.body,"proposed scope",4000,20)]);
    }else{
     const id=uuid(b.id);
     if(!["accepted","declined"].includes(b.status))fail(400,"Invalid decision.");
     const r=await db.query("update public.freelance_scope_changes set status=$3,decided_by=$2,decided_at=now() where id=$1 and project_id=$4 and proposed_by<>$2 and status='pending' returning id",[id,u.id,b.status,project]);
     if(!r.rowCount)fail(409,"Change cannot be decided.");
     if(b.status==="accepted")await db.query("insert into public.freelance_events(project_id,author_id,kind,body) select $1,$2,'scope approved',body from public.freelance_scope_changes where id=$3",[project,u.id,id]);
    }
   }else fail(400,"Unknown action.");
   return {ok:true};
  }));
 }catch(e){return jsonError(e);}
}
