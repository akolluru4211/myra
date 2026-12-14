import {workspace} from "@/lib/auth/workspace";
import {queryDb} from "@/lib/db-server";
import {payroll,roster} from "@/lib/staff-data";

export const dynamic="force-dynamic";
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function GET(req:Request){
 try {
  const all=new URL(req.url).searchParams.get("scope")==="hr";
  const actor=await workspace(all?"hr":"staff");
  if(!actor) return fail("Access denied",403);
  return Response.json({success:true,payroll:await payroll(all?undefined:actor.id)},{headers:{"Cache-Control":"private,no-store"}});
 } catch {return fail("Payroll unavailable",503)}
}

export async function POST(req:Request){
 try{
  const actor=await workspace("hr");
  if(!actor) return fail("Access denied",403);
  const data=await req.json().catch(()=>null);
  if(data?.action==="record-paid"){
   const result=await queryDb("UPDATE public.staff_payroll SET paid_at=now(),paid_by=$1 WHERE id::text=$2 AND employee_id<>$1 AND paid_at IS NULL RETURNING id",[actor.id,data.id]);
   return result.rowCount?Response.json({success:true}):fail("Record unavailable or already paid",409);
  }
  const {employee,period,base,allowances,deductions}=data||{};
  if(!employee || employee===actor.id || !/^20\d\d-(0[1-9]|1[0-2])$/.test(period) ||
     ![base,allowances,deductions].every(v=>typeof v==="string" && /^\d{1,10}(\.\d{1,2})?$/.test(v)) ||
     Number(base)<=0 || Number(deductions)>Number(base)+Number(allowances)) return fail("Check employee, month and amounts. You cannot issue your own payslip.");
  const result=await queryDb(`INSERT INTO public.staff_payroll(employee_id,period,base,allowances,deductions,created_by)
    SELECT id,$2::date,$3::numeric,$4::numeric,$5::numeric,$6::uuid FROM (${roster}) staff WHERE id::text=$1
    ON CONFLICT DO NOTHING RETURNING id`,[employee,period+"-01",base,allowances,deductions,actor.id]);
  return result.rowCount?Response.json({success:true},{status:201}):fail("Employee unavailable or month already recorded",409);
 }catch{return fail("Unable to update payroll",503)}
}
