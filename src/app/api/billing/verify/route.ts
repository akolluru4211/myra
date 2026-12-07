import { NextRequest, NextResponse } from "next/server";
import * as crypto from "crypto";
import { getDbPool } from "@/lib/db-server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";
import { logger } from "@/lib/logger";
import { computeSubscriptionExpirySummary } from "@/lib/billing/subscription-expiry";

export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || `req-${Date.now()}`;
  const log = logger.child({ request_id: requestId, route: "/api/billing/verify", service: "billing" });

  // Rate limit: 10 payment verification attempts per IP per minute
  const ip = getClientIp(req);
  const rl = rateLimit(`billing-verify:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    log.warn("Billing verify rate limit exceeded", { ip });
    return NextResponse.json(
      { error: "Too many payment requests. Please wait before retrying." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((rl.reset - Date.now()) / 1000)),
          "x-request-id": requestId,
        },
      }
    );
  }

  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = { id: authUser.userId };

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      cycle = "monthly",
      plan: requestedPlan = "pro",
    } = await req.json().catch(() => ({}));

    if (
      typeof razorpay_order_id !== "string" ||
      !razorpay_order_id.trim() ||
      typeof razorpay_payment_id !== "string" ||
      !razorpay_payment_id.trim() ||
      typeof razorpay_signature !== "string" ||
      !razorpay_signature.trim()
    ) {
      return NextResponse.json(
        { error: "Missing required payment verification fields (razorpay_order_id, razorpay_payment_id, razorpay_signature)." },
        { status: 400 }
      );
    }

    const plan = requestedPlan === "premium" ? "premium" : "pro";

    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
    if (!keySecret) {
      // Payment verification is impossible without the real secret key.
      // Never fall back to a mock value — that would allow any signature to pass.
      console.error("[billing/verify] RAZORPAY_KEY_SECRET is not configured.");
      return NextResponse.json(
        { error: "Payment verification is temporarily unavailable. Please contact support." },
        { status: 503 }
      );
    }

    // Strict constant-time HMAC-SHA256 signature verification (prevents timing side-channels)
    const generatedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const genBuf = Buffer.from(generatedSignature, "utf8");
    const sigBuf = Buffer.from(typeof razorpay_signature === "string" ? razorpay_signature : "", "utf8");

    if (genBuf.length !== sigBuf.length || !crypto.timingSafeEqual(genBuf, sigBuf)) {
      return NextResponse.json(
        { error: "Invalid payment signature. Payment verification failed." },
        { status: 400 }
      );
    }

    const periodDays = cycle === "yearly" ? 365 : 30;
    const activatedAt = new Date().toISOString();
    const currentPeriodEnd = new Date(Date.now() + periodDays * 24 * 3600 * 1000).toISOString();

    // Pro: ₹49/mo (₹490/yr) | Premium: ₹99/mo (₹990/yr)
    let amountInr = 49;
    if (plan === "premium") {
      amountInr = cycle === "yearly" ? 990 : 99;
    } else {
      amountInr = cycle === "yearly" ? 490 : 49;
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // 1. Activate subscription strictly after verified payment signature
      await client.query(
        `INSERT INTO public.subscriptions (
           user_id, plan, status, razorpay_order_id, razorpay_payment_id,
           current_period_end, cancel_at_period_end, created_at, updated_at
         )
         VALUES ($1::uuid, $2, 'active', $3, $4, $5::timestamptz, false, NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           plan = EXCLUDED.plan,
           status = 'active',
           razorpay_order_id = EXCLUDED.razorpay_order_id,
           razorpay_payment_id = EXCLUDED.razorpay_payment_id,
           current_period_end = EXCLUDED.current_period_end,
           cancel_at_period_end = false,
           updated_at = NOW()`,
        [user.id, plan, razorpay_order_id, razorpay_payment_id, currentPeriodEnd]
      );

      // 2. Idempotent Payment History insert (avoid duplicates if webhook also fires)
      const existingPay = await client.query(
        `SELECT id FROM public.payment_history WHERE payment_id = $1 LIMIT 1`,
        [razorpay_payment_id]
      );
      if (existingPay.rowCount === 0) {
        await client.query(
          `INSERT INTO public.payment_history (
             user_id, order_id, payment_id, amount_inr, plan, status, created_at
           )
           VALUES ($1::uuid, $2, $3, $4, $5, 'success', NOW())`,
          [user.id, razorpay_order_id, razorpay_payment_id, amountInr, plan]
        );
      }

      // 3. Audit Logging (Zero Sensitive Financial PII)
      await client.query(
        `INSERT INTO public.audit_logs (
           id, actor_id, actor_role, action, target_type, target_id, metadata, created_at
         )
         VALUES (gen_random_uuid(), $1::text, 'user', 'billing.subscription_created', 'subscription', $1::text, $2::jsonb, NOW())`,
        [
          user.id,
          JSON.stringify({
            plan,
            cycle,
            orderId: razorpay_order_id,
            paymentId: razorpay_payment_id,
            currentPeriodEnd,
          }),
        ]
      );

      await client.query("COMMIT");
    } catch (dbErr) {
      await client.query("ROLLBACK");
      console.error("[billing/verify] Database activation error:", dbErr);
      return NextResponse.json(
        { error: "Payment was verified, but activating your subscription failed. Please contact support." },
        { status: 500 }
      );
    } finally {
      client.release();
    }

    const expiry = computeSubscriptionExpirySummary({
      plan,
      status: "active",
      activatedAt,
      currentPeriodEnd,
    });

    return NextResponse.json({
      success: true,
      plan,
      status: "active",
      activatedAt,
      currentPeriodEnd,
      expiry,
      subscription: {
        userId: user.id,
        plan,
        status: "active",
        activatedAt,
        currentPeriodEnd,
        cancelAtPeriodEnd: false,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
      },
    });
  } catch (error: any) {
    console.error("[Verify Payment Error]:", error);
    return NextResponse.json({ error: error.message || "Payment verification failed" }, { status: 500 });
  }
}
