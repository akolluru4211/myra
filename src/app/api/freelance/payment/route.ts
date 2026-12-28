import { NextRequest, NextResponse } from "next/server";
import { identity,sameOrigin,jsonError,fail,uuid,transaction,projectForUpdate } from "@/lib/freelance/server";
import { paymentConfig,razor,signatureValid,settle } from "@/lib/freelance/payment";
export const runtime="nodejs";
export async function POST(req:NextRequest) {
  try {
    sameOrigin(req);
    const user=await identity();
    const body=await req.json().catch(()=>fail(400,"Invalid request."));
    const id=uuid(body.projectId);
    const config=paymentConfig();
    if(body.action==="verify") {
      const orderId=String(body.orderId||""), paymentId=String(body.paymentId||"");
      const {getDbPool}=await import("@/lib/db-server");
      const {rows}=await getDbPool().query("select 1 from public.freelance_orders o join public.freelance_projects p on p.id=o.project_id where o.order_id=$1 and p.id=$2 and p.client_id=$3",[orderId,id,user.id]);
      if(!rows.length || !signatureValid(orderId+"|"+paymentId,String(body.signature||""),config.secret)) fail(403,"Invalid payment verification.");
      await settle(orderId,paymentId);
      return NextResponse.json({ok:true});
    }
    if(body.action!=="order") fail(400,"Invalid payment action.");
    const result=await transaction(async db=>{
      const p=await projectForUpdate(db,id);
      if(p.client_id!==user.id || p.status!=="assigned" || p.client_payment==="paid") fail(403,"Payment is unavailable.");
      const existing=await db.query("select * from public.freelance_orders where project_id=$1 and status='created'",[id]);
      const amount=Number(p.budget_paise)+Math.round(Number(p.budget_paise)*p.fee_bps/10000);
      if(existing.rows[0]) return {orderId:existing.rows[0].order_id,amount:Number(existing.rows[0].amount_paise),key:config.key,mode:config.mode};
      const order=await razor("orders",{amount,currency:"INR",receipt:"fr_"+id,notes:{freelanceProject:id}});
      if(!/^order_[A-Za-z0-9]+$/.test(order.id) || order.amount!==amount || order.currency!=="INR") fail(502,"Invalid provider order.");
      await db.query("insert into public.freelance_orders(order_id,project_id,amount_paise) values($1,$2,$3)",[order.id,id,amount]);
      await db.query("update public.freelance_projects set client_payment='pending' where id=$1",[id]);
      return {orderId:order.id,amount,key:config.key,mode:config.mode};
    });
    return NextResponse.json(result);
  } catch(e){return jsonError(e);}
}
