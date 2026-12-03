import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { queryDb } from "@/lib/db-server";
import { priceInPaise } from "@/lib/billing/plans";
import { liveCheckoutConfigured, razorpayCredentials } from "@/lib/billing/settlement";
import { rateLimit } from "@/lib/rate-limiter";

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site" || !req.headers.get("content-type")?.startsWith("application/json")) {
      return NextResponse.json({ error: "Send a same-site JSON request." }, { status: 415 });
    }
    const session = await resolveVerifiedSession(req.cookies.get("edworld_session")?.value);
    if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    if (!liveCheckoutConfigured()) {
      return NextResponse.json({ error: "Live checkout is temporarily unavailable." }, { status: 503 });
    }
    const userId = session.userId;
    const { plan, cycle } = await req.json().catch(() => ({})) ?? {};
    if ((plan !== "pro" && plan !== "premium") || (cycle !== "monthly" && cycle !== "yearly")) {
      return NextResponse.json({ error: "Choose a valid plan and payment period." }, { status: 400 });
    }
    if (!rateLimit("billing-order:" + userId, { limit: 5, windowMs: 60_000 }).allowed) {
      return NextResponse.json({ error: "Please wait before starting another checkout." }, { status: 429 });
    }
    const { rows } = await queryDb<{ age_band: string | null; pending: boolean }>(
      `SELECT p.age_band, EXISTS (SELECT 1 FROM public.billing_settlement_queue q
        WHERE q.user_id = p.id AND q.confirmed_at IS NULL AND q.refunded_at IS NULL) AS pending FROM public.profiles p WHERE p.id = $1`, [userId]);
    if (rows[0]?.age_band !== "18+") {
      return NextResponse.json({ error: "Paid plans are available to verified 18+ accounts." }, { status: 403 });
    }
    if (rows[0].pending) {
      return NextResponse.json({ error: "A payment is already awaiting bank settlement." }, { status: 409 });
    }
    const { key, secret } = razorpayCredentials();
    const razorpay = new Razorpay({ key_id: key, key_secret: secret });
    const amount = priceInPaise(plan, cycle);
    const order = await razorpay.orders.create({
      amount, currency: "INR", receipt: randomUUID(), notes: { userId, plan, cycle },
    });
    return NextResponse.json({ success: true, orderId: order.id, amount, currency: "INR", keyId: key });
  } catch {
    return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
  }
}
