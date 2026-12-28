import { NextRequest, NextResponse } from 'next/server';
import { fail,jsonError } from '@/lib/freelance/server';
import { signatureValid } from '@/lib/freelance/payment';
import { processVerifiedFreelanceEvent } from '@/lib/freelance/payment-events';
export const runtime='nodejs';
export async function POST(req:NextRequest) {
 try {
  const secret=process.env.FREELANCE_RAZORPAY_WEBHOOK_SECRET;
  if(!secret) fail(503,'Dedicated webhook not configured. Use the billing webhook.');
  const raw=await req.text();
  if(raw.length>1000000 || !signatureValid(raw,req.headers.get('x-razorpay-signature')||'',secret)) fail(400,'Invalid webhook.');
  await processVerifiedFreelanceEvent(JSON.parse(raw));
  return NextResponse.json({received:true});
 }catch(e){return jsonError(e);}
}
