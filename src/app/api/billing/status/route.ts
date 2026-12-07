import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { getDbPool } from "@/lib/db-server";
import { computeSubscriptionExpirySummary } from "@/lib/billing/subscription-expiry";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      const subRes = await client.query(
        `SELECT user_id, plan, status, current_period_end, cancel_at_period_end,
                razorpay_order_id, razorpay_payment_id, created_at, updated_at
         FROM public.subscriptions
         WHERE user_id = $1::uuid
         LIMIT 1`,
        [authUser.userId]
      );

      let subRow = subRes.rows[0] || null;
      let effectivePlan = subRow?.plan || "free";
      let effectiveStatus = subRow?.status || "active";
      const activatedAt = subRow?.updated_at || subRow?.created_at || null;
      const currentPeriodEnd = subRow?.current_period_end
        ? new Date(subRow.current_period_end).toISOString()
        : null;

      const expiry = computeSubscriptionExpirySummary({
        plan: effectivePlan,
        status: effectiveStatus,
        activatedAt: activatedAt ? new Date(activatedAt).toISOString() : null,
        currentPeriodEnd,
      });

      // Automatically downgrade expired paid subscriptions in DB
      if (subRow && expiry.isExpired && effectiveStatus === "active") {
        effectivePlan = "free";
        effectiveStatus = "canceled";
        await client.query(
          `UPDATE public.subscriptions
           SET plan = 'free', status = 'canceled', updated_at = NOW()
           WHERE user_id = $1::uuid`,
          [authUser.userId]
        );
      }

      let paymentHistory: any[] = [];
      try {
        const histRes = await client.query(
          `SELECT id, order_id, payment_id, amount_inr, plan, status, created_at
           FROM public.payment_history
           WHERE user_id = $1::uuid
           ORDER BY created_at DESC
           LIMIT 25`,
          [authUser.userId]
        );
        paymentHistory = histRes.rows || [];
      } catch (histErr) {
        console.warn("[billing/status] payment_history query warning:", histErr);
      }

      return NextResponse.json({
        success: true,
        subscription: {
          userId: authUser.userId,
          plan: effectivePlan,
          status: effectiveStatus,
          activatedAt: activatedAt ? new Date(activatedAt).toISOString() : undefined,
          currentPeriodEnd: currentPeriodEnd || undefined,
          cancelAtPeriodEnd: Boolean(subRow?.cancel_at_period_end),
          razorpayOrderId: subRow?.razorpay_order_id || undefined,
          razorpayPaymentId: subRow?.razorpay_payment_id || undefined,
          interviewsUsedThisMonth: 0,
          resumesCreated: 0,
        },
        expiry,
        paymentHistory,
      });
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("[GET /api/billing/status Error]:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load subscription status" },
      { status: 500 }
    );
  }
}
