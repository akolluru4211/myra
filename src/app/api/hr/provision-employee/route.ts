import {workspace} from "@/lib/auth/workspace";
import {queryDb} from "@/lib/db-server";
export {GET} from "../employees/route";
export const dynamic="force-dynamic";

export async function POST(req:Request){
 try{
  const actor=await workspace("hr");
  if(!actor)return Response.json({error:"Access denied"},{status:403});
  const data=await req.json().catch(()=>null);
  if(![data?.email,data?.designation,data?.department].every(x=>typeof x==="string"&&x.trim()&&x.length<=150))
   return Response.json({error:"Check the email, department and position."},{status:400});
  const result=await queryDb(`WITH employee AS (
   UPDATE public.profiles p SET role='EMPLOYEE' FROM auth.users a
   WHERE p.id=a.id AND lower(a.email)=lower($1) AND a.email_confirmed_at IS NOT NULL
    AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now())
    AND p.id<>$2 AND upper(p.role::text) IN ('CLIENT','STUDENT') AND NOT coalesce(p.is_admin,false)
    AND coalesce(to_jsonb(p)->>'is_suspended','false')<>'true' RETURNING p.id)
   INSERT INTO public.staff_assignments(employee_id,department,designation,assigned_by)
   SELECT id,$3,$4,$2 FROM employee RETURNING employee_id`,[data.email.trim(),actor.id,data.department.trim(),data.designation.trim()]);
  return result.rowCount?Response.json({success:true}):Response.json({error:"No eligible verified student account found."},{status:409});
 }catch{return Response.json({error:"Could not assign employee access."},{status:503})}
}
