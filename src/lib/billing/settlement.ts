import Razorpay from "razorpay";
import { queryDb } from "@/lib/db-server";
import { priceInPaise, type BillingCycle, type PaidPlan } from "./plans";

export const paymentIdPattern = /^pay_[a-zA-Z0-9]+$/;
export const orderIdPattern = /^order_[a-zA-Z0-9]+$/;

export function liveCheckoutConfigured(): boolean {
  const key = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  return Boolean(key?.startsWith("rzp_live_") && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET);
}

export function razorpayCredentials() {
  const key = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key || !secret) throw new Error("Razorpay is unavailable.");
  return { key, secret };
}

export async function capturedPayment(paymentId: string, orderId: string, userId?: string) {
  const { key, secret } = razorpayCredentials();
  const razorpay = new Razorpay({ key_id: key, key_secret: secret });
  const [order, payment] = await Promise.all([razorpay.orders.fetch(orderId), razorpay.payments.fetch(paymentId)]);
  const owner = order.notes?.userId;
  const plan = order.notes?.plan;
  const cycle = order.notes?.cycle;
  if (typeof owner !== "string" || (userId && owner !== userId) ||
    (plan !== "pro" && plan !== "premium") || (cycle !== "monthly" && cycle !== "yearly") ||
    payment.id !== paymentId || order.id !== orderId || payment.order_id !== orderId ||
    payment.status !== "captured" || Number(payment.amount_refunded) !== 0 ||
    payment.currency !== "INR" || order.currency !== "INR") return null;
  const amount = plan === "premium" && !order.notes?.priceVersion
    ? 9900 * (cycle === "yearly" ? 10 : 1)
    : priceInPaise(plan, cycle);
  if (Number(payment.amount) !== amount || Number(order.amount) !== amount) return null;
  return { owner, plan, cycle, amount };
}

export async function recordCapturedPayment(paymentId: string, orderId: string, userId?: string) {
  const payment = await capturedPayment(paymentId, orderId, userId);
  if (!payment) return null;
  await queryDb(`INSERT INTO public.billing_settlement_queue
    (payment_id, order_id, user_id, plan, cycle, amount_paise)
    VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (payment_id) DO NOTHING`,
    [paymentId, orderId, payment.owner, payment.plan, payment.cycle, payment.amount]);
  return payment;
}

export async function matchesBankSettlement(input: { paymentId: string; orderId: string; date: string; utr: string; amount: number }) {
  const { key, secret } = razorpayCredentials();
  if (!key.startsWith("rzp_live_")) return null;
  const [year, month, day] = input.date.split("-");
  const headers = { Authorization: "Basic " + Buffer.from(key + ":" + secret).toString("base64") };
  for (let skip = 0; skip < 10000; skip += 100) {
    const response = await fetch(`https://api.razorpay.com/v1/settlements/recon/combined?year=${year}&month=${month}&day=${day}&count=100&skip=${skip}`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("Settlement reconciliation is unavailable.");
    const { items } = await response.json();
    if (!Array.isArray(items)) throw new Error("Unexpected settlement response.");
    const match = items.find(item => item.type === "payment" && item.entity_id === input.paymentId &&
      item.order_id === input.orderId && item.settled === true && Number(item.amount) === input.amount &&
      item.currency === "INR" && item.settlement_utr === input.utr && /^setl_[a-zA-Z0-9]+$/.test(item.settlement_id));
    if (match) {
      const settlement = await fetch("https://api.razorpay.com/v1/settlements/" + match.settlement_id,
        { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!settlement.ok) throw new Error("Settlement status is unavailable.");
      const data = await settlement.json();
      return data.id === match.settlement_id && data.status === "processed" && data.utr === input.utr ? data.id as string : null;
    }
    if (items.length < 100) return null;
  }
  throw new Error("Settlement report exceeds the reconciliation limit.");
}

export type QueuedPayment = {
  payment_id: string;
  order_id: string;
  user_id: string;
  plan: PaidPlan;
  cycle: BillingCycle;
  amount_paise: number;
  captured_at: string;
  confirmed_at: string | null;
};
