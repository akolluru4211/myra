import { createHmac, timingSafeEqual } from "crypto";
import { fail, transaction } from "./server";
export function paymentConfig() {
  const key=process.env.RAZORPAY_KEY_ID, secret=process.env.RAZORPAY_KEY_SECRET;
  const mode=process.env.FREELANCE_RAZORPAY_MODE || "test";
  if (process.env.VERCEL_ENV==="production" && mode!=="live") fail(503,"Test payments are disabled in production.");
  if (!key || !secret || !(process.env.FREELANCE_RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET) || !["test","live"].includes(mode) || !key.startsWith("rzp_"+mode+"_")) fail(503,"Razorpay is not configured for this environment.");
  return {key,secret,mode};
}
export function signatureValid(raw:string, signature:string, secret:string) {
  if(!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected=createHmac("sha256",secret).update(raw).digest();
  return timingSafeEqual(expected,Buffer.from(signature,"hex"));
}
export async function razor(path:string, body?:unknown) {
  const {key,secret}=paymentConfig();
  const response=await fetch("https://api.razorpay.com/v1/"+path,{
    method:body ? "POST":"GET", cache:"no-store", signal:AbortSignal.timeout(15000),
    headers:{Authorization:"Basic "+Buffer.from(key+":"+secret).toString("base64"),"Content-Type":"application/json"},
    ...(body ? {body:JSON.stringify(body)}:{})
  });
  if(!response.ok) fail(502,"Payment provider is temporarily unavailable.");
  return response.json();
}
export async function settle(orderId:string,paymentId:string) {
  if(!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) fail(400,"Invalid payment reference.");
  const payment=await razor("payments/"+paymentId);
  if(payment.order_id!==orderId || payment.status!=="captured" || payment.currency!=="INR" || payment.amount_refunded!==0) fail(409,"Payment is not captured.");
  return transaction(async db=>{
    const {rows}=await db.query("select * from public.freelance_orders where order_id=$1 for update",[orderId]);
    const order=rows[0];
    if(!order || Number(order.amount_paise)!==payment.amount || order.status==="refunded") fail(409,"Payment does not match the project order.");
    if(order.status==="captured") return {ok:true};
    const updated=await db.query("update public.freelance_projects set client_payment='paid',updated_at=now() where id=$1 and status='assigned' and client_payment='pending' returning id",[order.project_id]);
    if(!updated.rowCount) fail(409,"Project cannot accept payment.");
    await db.query("update public.freelance_orders set status='captured',payment_id=$2 where order_id=$1",[orderId,paymentId]);
    return {ok:true};
  });
}
