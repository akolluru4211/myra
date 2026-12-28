import { syncEntry } from "@/lib/billing/edthon";
import { recordCapturedPayment, orderIdPattern, paymentIdPattern } from "@/lib/billing/settlement";
import { NextRequest, NextResponse } from "next/server";
import * as crypto from "crypto";
import { getDbPool } from "@/lib/db-server";

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("x-razorpay-signature");
    const rawBody = await req.text();
    if (rawBody.length > 1000000) return NextResponse.json({error:"Webhook too large."},{status:413});
    if (!signature) {
      return NextResponse.json({ error: "Missing x-razorpay-signature header." }, { status: 400 });
    }

    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error("[billing/webhook] RAZORPAY_WEBHOOK_SECRET is not configured.");
      return NextResponse.json({ error: "Webhook verification unavailable." }, { status: 500 });
    }

    // Strict constant-time Webhook HMAC-SHA256 signature verification
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const expBuf = Buffer.from(expectedSignature, "utf8");
    const sigBuf = Buffer.from(signature, "utf8");
    if (expBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expBuf, sigBuf)) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
    }

    const payload = JSON.parse(rawBody || "{}");
    const event = payload.event;
    if(['payment.captured','order.paid','refund.processed'].includes(event)) {
      const {processVerifiedFreelanceEvent}=await import('@/lib/freelance/payment-events');
      if(await processVerifiedFreelanceEvent(payload)) return NextResponse.json({received:true,freelance:true});
    }
    const entryId = payload.payload?.payment_link?.entity?.notes?.edthonEntry ||
      payload.payload?.payment?.entity?.notes?.edthonEntry;
    if (entryId && ["payment_link.paid","payment.captured","order.paid"].includes(event)) {
      const registered = await syncEntry(entryId, payload.payload?.payment?.entity?.id);
      return NextResponse.json({received:true,registered}, {status:registered ? 200 : 503});
    }
    if (event === "payment.captured" || event === "order.paid" || event === "subscription.charged") {
      const payment = payload.payload?.payment?.entity;
      if (!paymentIdPattern.test(payment?.id) || !orderIdPattern.test(payment?.order_id)) {
        return NextResponse.json({ received: true, ignored: true });
      }
      const captured = await recordCapturedPayment(payment.id, payment.order_id);
      return NextResponse.json({ received: true, queued: Boolean(captured) });
    }
    const client = await getDbPool().connect();
    try {
      if (event === "refund.processed") {
        const paymentId = payload.payload?.refund?.entity?.payment_id;
        if (paymentIdPattern.test(paymentId)) {
          await client.query("UPDATE public.edthon_entries SET refunded_at=coalesce(refunded_at,now()) WHERE payment_id=$1", [paymentId]);
          await client.query(
            "UPDATE public.billing_settlement_queue SET refunded_at = COALESCE(refunded_at, now()) WHERE payment_id = $1",
            [paymentId]
          );
        }
      } else if (event === "subscription.cancelled" || event === "subscription.halted") {
        const subEntity = payload.payload?.subscription?.entity;
        const userId = subEntity?.notes?.userId;
        if (userId) {
          await client.query(
            `UPDATE public.subscriptions
             SET plan = 'free', status = 'canceled', updated_at = NOW()
             WHERE user_id = $1::uuid`,
            [userId]
          );
        }
      } else if (event === "settlement.processed") {
        // Track Razorpay bank settlement lifecycle (Settlement ID + UTR)
        const settlement = payload.payload?.settlement?.entity;
        if (settlement?.id) {
          await client.query(
            `INSERT INTO public.audit_logs (
               id, actor_id, actor_role, action, target_type, target_id, metadata, created_at
             )
             VALUES (gen_random_uuid(), 'razorpay_settlement', 'system_webhook', 'billing.settlement_processed', 'settlement', $1, $2::jsonb, NOW())`,
            [
              settlement.id,
              JSON.stringify({
                settlement_id: settlement.id,
                utr: settlement.utr || null,
                amount_paise: settlement.amount || 0,
                fees_paise: settlement.fees || 0,
                tax_paise: settlement.tax || 0,
                status: settlement.status || "processed",
              }),
            ]
          );
        }
      }

      // Write audit log entry for every webhook lifecycle event
      try {
        await client.query(
          `INSERT INTO public.audit_logs (
             id, actor_id, actor_role, action, target_type, target_id, metadata, created_at
           )
           VALUES (gen_random_uuid(), $1::text, 'system_webhook', $2, 'subscription', $3, $4::jsonb, NOW())`,
          [
            payload.payload?.payment?.entity?.notes?.userId || "system",
            `webhook.${event}`,
            payload.payload?.payment?.entity?.id || event || "unknown",
            JSON.stringify({ event, received_at: new Date().toISOString() }),
          ]
        );
      } catch (e) {
        console.warn("Webhook audit log insert note:", e);
      }
    } finally {
      client.release();
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 503 });
  }
}
