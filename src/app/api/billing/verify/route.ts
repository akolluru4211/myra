import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";
import { liveCheckoutConfigured, orderIdPattern, paymentIdPattern, razorpayCredentials, recordCapturedPayment } from "@/lib/billing/settlement";
import { rateLimit } from "@/lib/rate-limiter";

export async function GET(req: NextRequest) {
  try {
    const user = (await resolveVerifiedSession(req.cookies.get("edworld_session")?.value))?.userId;
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { rows } = await queryDb(`SELECT
      COALESCE((SELECT jsonb_agg(recent ORDER BY recent.captured_at DESC) FROM (
        SELECT payment_id, plan, cycle, amount_paise, captured_at, confirmed_at, refunded_at
        FROM public.billing_settlement_queue WHERE user_id = $1 ORDER BY captured_at DESC LIMIT 20
      ) recent), '[]'::jsonb) AS payments,
      (SELECT jsonb_build_object('plan', s.plan, 'current_period_end', s.current_period_end)
       FROM public.subscriptions s WHERE s.user_id = $1 AND s.plan IN ('pro', 'premium')
         AND s.status = 'active' AND s.current_period_end > now()
         AND NOT EXISTS (
           SELECT 1 FROM public.billing_settlement_queue q WHERE q.payment_id = s.razorpay_payment_id AND q.refunded_at IS NOT NULL
         )) AS subscription`, [user]);
    return NextResponse.json({ ...rows[0], checkoutAvailable: liveCheckoutConfigured() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Payment status is unavailable." }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = (await resolveVerifiedSession(req.cookies.get("edworld_session")?.value))?.userId;
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!rateLimit("billing-verify:" + user, { limit: 10, windowMs: 60_000 }).allowed) {
      return NextResponse.json({ error: "Please wait before retrying." }, { status: 429 });
    }
    const body = await req.json().catch(() => null);
    const order = body?.razorpay_order_id;
    const payment = body?.razorpay_payment_id;
    const signature = body?.razorpay_signature;
    if (typeof order !== "string" || !orderIdPattern.test(order) || typeof payment !== "string" ||
      !paymentIdPattern.test(payment) || typeof signature !== "string" || !/^[0-9a-f]{64}$/i.test(signature)) {
      return NextResponse.json({ error: "Invalid checkout details." }, { status: 400 });
    }
    const expected = createHmac("sha256", razorpayCredentials().secret).update(order + "|" + payment).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
      return NextResponse.json({ error: "Invalid payment signature." }, { status: 400 });
    }
    const recorded = await recordCapturedPayment(payment, order, user);
    if (!recorded) return NextResponse.json({ error: "Capture is not confirmed yet. Check your payment status before paying again." }, { status: 409 });
    return NextResponse.json({ success: true, status: "pending_settlement" }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "Payment status is unavailable. If charged, check again before paying." }, { status: 503 });
  }
}
