import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { orderIdPattern, paymentIdPattern, recordCapturedPayment } from "@/lib/billing/settlement";
import { queryDb } from "@/lib/db-server";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return NextResponse.json({ error: "Webhook unavailable." }, { status: 503 });
    const raw = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    if (!signature || !/^[0-9a-f]{64}$/i.test(signature) ||
      !timingSafeEqual(createHmac("sha256", secret).update(raw).digest(), Buffer.from(signature, "hex"))) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
    }
    const payload = JSON.parse(raw);
    if (payload.event === "payment.captured") {
      const payment = payload.payload?.payment?.entity;
      if (typeof payment?.id === "string" && paymentIdPattern.test(payment.id) &&
        typeof payment.order_id === "string" && orderIdPattern.test(payment.order_id)) {
        await recordCapturedPayment(payment.id, payment.order_id);
      }
    }
    if (payload.event === "refund.processed") {
      const payment = payload.payload?.refund?.entity?.payment_id;
      if (typeof payment === "string" && paymentIdPattern.test(payment)) {
        await queryDb(`WITH refunded AS (
          UPDATE public.billing_settlement_queue SET refunded_at = now() WHERE payment_id = $1 RETURNING payment_id
        )
        UPDATE public.subscriptions SET status = 'canceled', updated_at = now()
          WHERE razorpay_payment_id = $1`, [payment]);
      }
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 503 });
  }
}
