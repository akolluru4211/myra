import {workspace} from "@/lib/auth/workspace";
import {queryDb} from "@/lib/db-server";
import {roster} from "@/lib/staff-data";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  if(!await workspace("hr"))return Response.json({error:"Access denied"},{status:403});
  return Response.json({success:true,employees:(await queryDb(roster)).rows},{headers:{"Cache-Control":"private,no-store"}});
 }catch{return Response.json({error:"Directory unavailable"},{status:503})}
}
