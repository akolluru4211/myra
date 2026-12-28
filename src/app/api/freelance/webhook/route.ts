import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { fail,jsonError } from "@/lib/freelance/server";
import { signatureValid,settle } from "@/lib/freelance/payment";
export const runtime="nodejs";
export async function POST(req:NextRequest) {
  try {
    const secret=process.env.FREELANCE_RAZORPAY_WEBHOOK_SECRET;
    if(!secret) fail(503,"Webhook not configured.");
    const raw=await req.text();
    if(raw.length>1000000 || !signatureValid(raw,req.headers.get("x-razorpay-signature")||"",secret)) fail(400,"Invalid webhook.");
    const event=JSON.parse(raw);
    if(event.event==="payment.captured") {
      const p=event.payload?.payment?.entity;
      if(!p) fail(400,"Missing payment.");
      const known=await getDbPool().query("select 1 from public.freelance_orders where order_id=$1",[p.order_id]);
      if(known.rowCount) await settle(p.order_id,p.id);
    }
    if(event.event==="refund.processed") {
      const refund=event.payload?.refund?.entity, paymentId=refund?.payment_id;
      if(typeof paymentId==="string" && /^pay_[A-Za-z0-9]+$/.test(paymentId) &&
         typeof refund.id==="string" && /^rfnd_[A-Za-z0-9]+$/.test(refund.id) &&
         Number.isSafeInteger(refund.amount) && refund.amount>0) {
        const {transaction}=await import("@/lib/freelance/server");
        await transaction(async db=>{
          const order=(await db.query("select * from public.freelance_orders where payment_id=$1 for update",[paymentId])).rows[0];
          if(!order || !["captured","refunded"].includes(order.status) || refund.amount>Number(order.amount_paise)) return;
          await db.query("insert into public.edworld_payment_refunds(refund_id,scope,payment_id,amount) values($1,'freelance',$2,$3) on conflict do nothing",[refund.id,paymentId,refund.amount]);
          const total=Number((await db.query("select coalesce(sum(amount),0) total from public.edworld_payment_refunds where scope='freelance' and payment_id=$1",[paymentId])).rows[0].total);
          if(total<Number(order.amount_paise) || order.status==="refunded") return;
          await db.query("update public.freelance_orders set status='refunded' where order_id=$1",[order.order_id]);
          await db.query("update public.freelance_projects set client_payment='refunded',updated_at=now() where id=$1",[order.project_id]);
        });
      }
    }
    return NextResponse.json({received:true});
  } catch(e){return jsonError(e);}
}
