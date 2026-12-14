import {workspace} from "@/lib/auth/workspace";
import {queryDb} from "@/lib/db-server";
import {roster} from "@/lib/staff-data";

export const dynamic="force-dynamic";
const fail=(error:string,status=400)=>Response.json({error},{status});
const unavailable=()=>fail("Staff records unavailable. Please retry.",503);
const fields=`details || jsonb_build_object('id',id,'createdAt',created_at,'updatedAt',updated_at) AS item`;
export async function GET(req:Request){
 try{
  const hr=new URL(req.url).searchParams.get("scope")==="hr";
  const actor=await workspace(hr?"hr":"staff");
  if(!actor) return fail("Access denied",403);
  const entries=await queryDb(`SELECT kind,${fields} FROM public.staff_entries WHERE ${hr?"kind IN ('candidate','leave')":"owner_id=$1 AND kind IN ('leave','task','goal')"} ORDER BY created_at DESC`,hr?[]:[actor.id]);
  const items=(kind:string)=>entries.rows.filter(r=>r.kind===kind).map(r=>r.item);
  const team=await queryDb(hr?roster:`SELECT id,name,department,designation FROM (${roster}) team`);
  const documents=hr? (await queryDb(`SELECT id,title,category AS "documentType",file_size_bytes||' bytes' AS "fileSize",access_role AS visibility FROM public.hr_documents WHERE access_role IN ('ALL','HR','EMPLOYEE') ORDER BY created_at DESC`)).rows:[];
  return Response.json({team:team.rows,documents,candidates:items("candidate"),leaves:items("leave"),tasks:items("task"),goals:items("goal")},{headers:{"Cache-Control":"private,no-store"}});
 }catch{return unavailable()}
}

export async function POST(req:Request){
 try{
  const body=await req.json().catch(()=>null);
  const {action,id,value}=body||{};
  const actor=await workspace(["candidate","stage","decision"].includes(action)?"hr":"staff");
  if(!actor) return fail("Access denied",403);
  const text=(key:string)=>typeof value?.[key]==="string"?value[key].trim():"";
  let details;
  if(action==="candidate"){
    const fullName=text("fullName"),email=text("email"),appliedRole=text("appliedRole");
    if(!fullName||!appliedRole||!/^\S+@\S+\.\S+$/.test(email)||!Number.isFinite(value.experienceYears)||value.experienceYears<0) return fail("Check candidate details");
    details={fullName,email,appliedRole,department:text("department"),phone:text("phone"),experienceYears:value.experienceYears,currentStage:"Applied",notes:[]};
  }else if(action==="leave"||action==="task"){
    const {rows:[person]}=await queryDb(roster+" AND p.id=$1",[actor.id]);
    if(!person) return fail("Access denied",403);
    if(action==="leave"){
      const startDate=text("startDate"),endDate=text("endDate"),reason=text("reason"),leaveType=text("leaveType");
      const daysCount=(Date.parse(endDate)-Date.parse(startDate))/86400000+1;
      if(![startDate,endDate].every(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d))||
        !(daysCount>0&&daysCount<=366)||!reason||!["CASUAL","SICK","PAID_VACATION","UNPAID","COMPENSATORY"].includes(leaveType)) return fail("Check leave dates, reason and type");
      details={employeeId:actor.id,employeeName:person.name,department:person.department,startDate,endDate,daysCount,reason,leaveType,status:"PENDING"};
    }else{
      if(!text("title")||!["LOW","MEDIUM","HIGH","URGENT"].includes(text("priority")))return fail("Check task details");
      details={title:text("title"),description:text("description"),project:text("project"),dueDate:text("dueDate"),priority:text("priority"),assigneeId:actor.id,assigneeName:person.name,status:"TODO",comments:[]};
    }
  }
  if(details){
    if(JSON.stringify(details).length>8000)return fail("Please shorten the entry");
    const result=await queryDb(`INSERT INTO public.staff_entries(kind,owner_id,details) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING ${fields}`,[action,actor.id,JSON.stringify(details)]);
    return result.rowCount?Response.json(result.rows[0].item):fail("Duplicate entry",409);
  }
  const decision=action==="decision";
  const task=action==="status";
  const allowed=decision?["APPROVED","REJECTED"]:task?["TODO","IN_PROGRESS","BLOCKED","IN_REVIEW","COMPLETED"]:["Applied","Screening","Interview","Selected","Offer","Onboarding","Rejected"];
  if(!["stage","decision","status"].includes(action)||!allowed.includes(value)||typeof id!=="string")return fail("Invalid update");
  const result=await queryDb(`UPDATE public.staff_entries SET details=details||$1::jsonb,updated_at=now(),reviewer=$2
    WHERE id::text=$3 AND kind=$4 ${decision?"AND details->>'status'='PENDING' AND owner_id<>$2":task?"AND owner_id=$2":""}
    RETURNING ${fields}`,[JSON.stringify({[action==="stage"?"currentStage":"status"]:value}),actor.id,id,decision?"leave":task?"task":"candidate"]);
  return result.rowCount?Response.json(result.rows[0].item):fail("Record unavailable or decision already made",409);
 }catch{return unavailable()}
}
