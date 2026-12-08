import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { queryDb } from "@/lib/db-server";
import { capturedPayment, matchesBankSettlement, paymentIdPattern, type QueuedPayment } from "@/lib/billing/settlement";

import { sendSettlementReceipts } from "@/lib/billing/receipts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function financeAdmin(req: NextRequest) {
  const authUser = await resolveAuthenticatedUser(req);
  if (!authUser) return null;
  if (authUser.isAdmin || ["ADMIN", "SUPER_ADMIN", "FOUNDER"].includes(String(authUser.role || "").toUpperCase())) {
    return authUser.userId;
  }
  return null;
}

async function fetchRecentRazorpaySettlements() {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret || keyId === "rzp_test_mock_key_id") return [];
  try {
    const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const res = await rzp.settlements.all({ count: 15 });
    return (res?.items || []).map((s: any) => ({
      id: s.id,
      amount_paise: Number(s.amount || 0),
      fees_paise: Number(s.fees || 0),
      tax_paise: Number(s.tax || 0),
      status: s.status || "created",
      utr: s.utr || null,
      created_at: s.created_at ? new Date(s.created_at * 1000).toISOString() : null,
    }));
  } catch (err) {
    console.warn("[billing-settlements] Razorpay settlements.all note:", (err as any)?.message);
    return [];
  }
}

export async function GET(req: NextRequest) {
  try {
    if (!await financeAdmin(req)) return json({ error: "Administrator access required." }, 403);
    const { rows } = await queryDb(`SELECT payment_id, order_id, plan, cycle, amount_paise, captured_at
      FROM public.billing_settlement_queue WHERE confirmed_at IS NULL AND refunded_at IS NULL ORDER BY captured_at LIMIT 100`);
    const [receipts, razorpaySettlements] = await Promise.all([
      queryDb(`SELECT q.payment_id FROM public.billing_settlement_queue q
      LEFT JOIN auth.users au ON au.id = q.user_id AND au.email_confirmed_at IS NOT NULL
      WHERE q.confirmed_at IS NOT NULL AND q.refunded_at IS NULL
        AND (q.finance_receipt_id IS NULL OR (au.email IS NOT NULL AND q.student_receipt_id IS NULL))
      ORDER BY q.confirmed_at DESC LIMIT 100`),
      fetchRecentRazorpaySettlements(),
    ]);
    return json({ payments: rows, pendingReceipts: receipts.rows.map(row => row.payment_id), razorpaySettlements });
  } catch {
    return json({ error: "The settlement queue is unavailable." }, 503);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site" || !req.headers.get("content-type")?.startsWith("application/json")) {
      return json({ error: "Send a same-site JSON request." }, 415);
    }
    const admin = await financeAdmin(req);
    if (!admin) return json({ error: "Administrator access required." }, 403);
    const { action, paymentId, date, utr, bankCreditConfirmed } = await req.json().catch(() => ({})) ?? {};
    if (typeof paymentId !== "string" || !paymentIdPattern.test(paymentId)) {
      return json({ error: "Choose a valid payment." }, 400);
    }
    if (action === "retry_receipts") {
      const receiptsAccepted = await sendSettlementReceipts(paymentId);
      return receiptsAccepted ? json({ success: true, receiptsAccepted }) : json({ error: "Receipt email is still pending." }, 503);
    }
    if (typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      typeof utr !== "string" || !/^[A-Za-z0-9-]{6,64}$/.test(utr) || bankCreditConfirmed !== true) {
      return json({ error: "Enter the settlement report date and bank UTR after confirming the credit." }, 400);
    }

    const { rows } = await queryDb<QueuedPayment>("SELECT * FROM public.billing_settlement_queue WHERE payment_id = $1", [paymentId]);
    const queued = rows[0];
    if (!queued) return json({ error: "Payment is not in the settlement queue." }, 404);
    if (queued.confirmed_at) return json({ success: true, receiptsAccepted: await sendSettlementReceipts(paymentId) });
    const settlement = await matchesBankSettlement({ paymentId, date, utr, orderId: queued.order_id, amount: queued.amount_paise });
    if (!settlement) return json({ error: "Razorpay has no matching processed live settlement for this payment and UTR." }, 409);
    const captured = await capturedPayment(paymentId, queued.order_id, queued.user_id);
    if (!captured || captured.amount !== queued.amount_paise || captured.plan !== queued.plan || captured.cycle !== queued.cycle) {
      return json({ error: "This payment is no longer eligible for activation." }, 409);
    }

    const result = await queryDb(`WITH confirmed AS (
      UPDATE public.billing_settlement_queue
      SET confirmed_at = now(), confirmed_by = $2, settlement_id = $3
      WHERE payment_id = $1 AND confirmed_at IS NULL AND refunded_at IS NULL
      RETURNING user_id, plan, payment_id, order_id, cycle
    )
    INSERT INTO public.subscriptions AS existing
      (user_id, plan, status, razorpay_payment_id, razorpay_order_id, current_period_end, cancel_at_period_end, updated_at)
    SELECT user_id, plan, 'active', payment_id, order_id,
      now() + CASE WHEN cycle = 'yearly' THEN interval '365 days' ELSE interval '30 days' END, false, now() FROM confirmed
    ON CONFLICT (user_id) DO UPDATE SET
      plan = EXCLUDED.plan, status = 'active', razorpay_payment_id = EXCLUDED.razorpay_payment_id,
      razorpay_order_id = EXCLUDED.razorpay_order_id, cancel_at_period_end = false, grace_period_until = NULL,
      updated_at = now(), current_period_end = CASE WHEN existing.plan = EXCLUDED.plan AND existing.status = 'active'
        THEN greatest(now(), existing.current_period_end) + (EXCLUDED.current_period_end - now())
        ELSE EXCLUDED.current_period_end END`, [paymentId, admin, settlement]);
    if (!result.rowCount) {
      const current = await queryDb("SELECT confirmed_at, refunded_at FROM public.billing_settlement_queue WHERE payment_id = $1", [paymentId]);
      if (!current.rows[0]?.confirmed_at || current.rows[0].refunded_at) return json({ error: "This payment is no longer eligible for activation." }, 409);
    }
    return json({ success: true, receiptsAccepted: await sendSettlementReceipts(paymentId) });
  } catch {
    return json({ error: "Settlement confirmation is unavailable. Please retry." }, 503);
  }
}
