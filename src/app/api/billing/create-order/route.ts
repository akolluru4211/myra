import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { queryDb } from "@/lib/db-server";
import { priceInPaise } from "@/lib/billing/plans";
import { liveCheckoutConfigured } from "@/lib/billing/settlement";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = { id: authUser.userId };
    const { rows } = await queryDb("SELECT coalesce((to_jsonb(p)->>'is_suspended')::boolean,false) AS suspended FROM public.profiles p WHERE p.id = $1::uuid", [user.id]);
    if (!rows[0] || rows[0].suspended) {
      return NextResponse.json(
        { error: "Checkout requires an active student profile." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { plan, cycle } = body ?? {};
    if ((plan !== "premium" && plan !== "pro") || (cycle !== "monthly" && cycle !== "yearly") ||
        body.amount !== undefined || body.currency !== undefined) {
      return NextResponse.json({ error: "Select a valid plan and billing period." }, { status: 400 });
    }
    if (!liveCheckoutConfigured()) {
      return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
    }
    const pending = await queryDb(
      "SELECT payment_id FROM public.billing_settlement_queue WHERE user_id = $1::uuid AND confirmed_at IS NULL AND refunded_at IS NULL LIMIT 1",
      [user.id]
    );
    if (pending.rows.length) {
      return NextResponse.json({ error: "A payment is awaiting bank settlement. Check your billing history before paying again." }, { status: 409 });
    }
    const amount = priceInPaise(plan, cycle);
    const currency = "INR";
    const receipt = crypto.randomUUID();
    const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

    if (!keyId || !keySecret || keyId === "rzp_test_mock_key_id") {
      console.error("[billing/create-order] Razorpay credentials are not configured.");
      return NextResponse.json(
        { error: "Payment gateway is not configured. Please contact support." },
        { status: 500 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const order = await razorpay.orders.create({
      amount, currency, receipt,
      notes: { userId: user.id, plan, cycle, priceVersion: "2" },
    });
    return NextResponse.json({
      success: true,
      order_id: order.id,
      orderId: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      keyId,
    });
  } catch {
    return NextResponse.json({ error: "Could not create the checkout order." }, { status: 503 });
  }
}
