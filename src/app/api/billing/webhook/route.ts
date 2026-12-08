import { NextRequest, NextResponse } from "next/server";
import * as crypto from "crypto";
import { getDbPool } from "@/lib/db-server";

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("x-razorpay-signature");
    const rawBody = await req.text();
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
    const pool = getDbPool();
    const client = await pool.connect();

    try {
      if (event === "payment.captured" || event === "order.paid" || event === "subscription.charged") {
        const payment = payload.payload?.payment?.entity;
        const userId = payment?.notes?.userId;
        const plan = payment?.notes?.plan === "premium" ? "premium" : "pro";
        const cycle = payment?.notes?.cycle === "yearly" ? "yearly" : "monthly";
        const periodDays = cycle === "yearly" ? 365 : 30;
        const currentPeriodEnd = new Date(Date.now() + periodDays * 24 * 3600 * 1000).toISOString();

        if (userId) {
          await client.query(
            `INSERT INTO public.subscriptions (
               user_id, plan, status, razorpay_order_id, razorpay_payment_id,
               current_period_end, cancel_at_period_end, created_at, updated_at
             )
             VALUES ($1::uuid, $2, 'active', $3, $4, $5::timestamptz, false, NOW(), NOW())
             ON CONFLICT (user_id) DO UPDATE SET
               plan = EXCLUDED.plan,
               status = 'active',
               razorpay_order_id = COALESCE(EXCLUDED.razorpay_order_id, public.subscriptions.razorpay_order_id),
               razorpay_payment_id = EXCLUDED.razorpay_payment_id,
               current_period_end = EXCLUDED.current_period_end,
               cancel_at_period_end = false,
               updated_at = NOW()`,
            [userId, plan, payment?.order_id || null, payment?.id || null, currentPeriodEnd]
          );

          if (payment?.id) {
            const existingPay = await client.query(
              `SELECT id FROM public.payment_history WHERE payment_id = $1 LIMIT 1`,
              [payment.id]
            );
            if (existingPay.rowCount === 0) {
              const amountInr = payment.amount ? Math.round(Number(payment.amount) / 100) : plan === "premium" ? 99 : 49;
              await client.query(
                `INSERT INTO public.payment_history (
                   user_id, order_id, payment_id, amount_inr, plan, status, created_at
                 )
                 VALUES ($1::uuid, $2, $3, $4, $5, 'success', NOW())`,
                [userId, payment.order_id || null, payment.id, amountInr, plan]
              );
            }
          }
        }
      } else if (event === "payment.failed") {
        const payment = payload.payload?.payment?.entity;
        const userId = payment?.notes?.userId;
        if (userId) {
          const gracePeriodEnd = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
          await client.query(
            `UPDATE public.subscriptions
             SET status = 'past_due', updated_at = NOW()
             WHERE user_id = $1::uuid`,
            [userId]
          );
          void gracePeriodEnd;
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
  } catch (error: any) {
    console.error("[Razorpay Webhook Error]:", error);
    return NextResponse.json({ error: error.message || "Webhook processing failed" }, { status: 500 });
  }
}
