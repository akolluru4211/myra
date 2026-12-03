"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { myraDailyLimit, planName, priceInPaise, type BillingCycle, type PaidPlan } from "@/lib/billing/plans";

type Payment = { payment_id: string; plan: PaidPlan; amount_paise: number; confirmed_at: string | null; refunded_at: string | null };
type CheckoutResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayConstructor = new (options: {
  key: string; amount: number; currency: string; name: string; description: string; order_id: string;
  handler: (response: CheckoutResponse) => Promise<void>; modal: { ondismiss: () => void };
}) => { open: () => void };

let checkoutScript: Promise<void> | undefined;
function loadCheckout() {
  if (!checkoutScript) {
    checkoutScript = new Promise<void>((resolve, reject) => {
      if ((window as Window & { Razorpay?: RazorpayConstructor }).Razorpay) return resolve();
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      const timeout = window.setTimeout(fail, 12_000);
      function fail() {
        window.clearTimeout(timeout);
        script.remove();
        checkoutScript = undefined;
        reject(new Error("Unable to load Razorpay Checkout."));
      }
      script.onload = () => { window.clearTimeout(timeout); resolve(); };
      script.onerror = fail;
      document.head.appendChild(script);
    });
  }
  return checkoutScript;
}

export default function BillingPage() {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<{ plan: PaidPlan; current_period_end: string } | null>(null);
  const [checkoutAvailable, setCheckoutAvailable] = useState<boolean | null>(null);
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const userId = user?.uid;
  const pending = payments.some(payment => !payment.confirmed_at && !payment.refunded_at);

  async function loadPayments(signal?: AbortSignal) {
    try {
      const response = await fetch("/api/billing/verify", { signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!signal?.aborted) {
        setPayments(data.payments);
        setCheckoutAvailable(data.checkoutAvailable === true);
        setSubscription(data.subscription);
        setStatusUnavailable(false);
      }
    } catch {
      if (!signal?.aborted) setStatusUnavailable(true);
    }
  }
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void loadPayments(controller.signal);
    return () => controller.abort();
  }, [userId]);

  useEffect(() => {
    if (!userId || !pending) return;
    const controller = new AbortController();
    const refresh = () => {
      if (!document.hidden) void loadPayments(controller.signal);
    };
    const interval = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, pending]);

  async function startCheckout(plan: PaidPlan) {
    if (processing || pending || statusUnavailable || !checkoutAvailable) return;
    setProcessing(true);
    setError(false);
    setMessage("");
    try {
      await loadCheckout();
      const Razorpay = (window as Window & { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!Razorpay) throw new Error("Razorpay Checkout is unavailable.");
      const response = await fetch("/api/billing/create-order", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, cycle }) });
      const order = await response.json();
      if (!response.ok) throw new Error(order.error || "Unable to begin checkout.");
      new Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
        name: "EdWorld Co.", description: `${planName[plan]} · ${cycle === "yearly" ? "365 days" : "30 days"}`,
        modal: { ondismiss: () => setProcessing(false) },
        handler: async result => {
          try {
            const res = await fetch("/api/billing/verify", { method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify(result) });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Unable to confirm the payment.");
            setMessage("Payment captured.");
          } catch (err) {
            setError(true);
            setMessage(err instanceof Error ? err.message : "Unable to confirm the payment. Check payment status before paying again.");
          } finally {
            await loadPayments();
            setProcessing(false);
          }
        },
      }).open();
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : "Unable to start checkout.");
      setProcessing(false);
    }
  }

  return <div className="mx-auto max-w-6xl space-y-8 text-slate-950">
    <header className="space-y-3 border-b border-blue-100 pb-6">
      <h1 className="text-4xl font-semibold tracking-tight">Choose your EdWorld plan</h1>
      <p className="max-w-2xl text-slate-700">Compare Free, Pro, and Plus for study help, interview practice, and career tools.</p>
      <p className="flex items-start gap-2 text-sm text-blue-900"><ShieldCheck className="size-5 shrink-0" /> One-time Razorpay payment. Paid access begins once EdWorld confirms the bank deposit.</p>
    </header>
    <div aria-label="Payment period" className="flex flex-wrap items-center gap-2">
      {(["monthly", "yearly"] as const).map(period => <button key={period} type="button" aria-pressed={cycle === period} disabled={processing}
        onClick={() => setCycle(period)} className={cycle === period ? "min-h-11 rounded-lg bg-blue-700 px-4 text-white" : "min-h-11 rounded-lg bg-blue-50 px-4 text-blue-900"}>
        {period === "monthly" ? "30 days" : "365 days · Save 17%"}
      </button>)}
    </div>
    {message && <p role={error ? "alert" : "status"} className={error ? "text-red-700" : "text-blue-800"}>{message}</p>}
    {!pending && subscription && <p role="status" className="rounded-lg bg-blue-50 p-4 text-blue-900">Your EdWorld {planName[subscription.plan]} plan is active.</p>}
    {checkoutAvailable === false && <p role="status" className="text-slate-700">Paid checkout is temporarily unavailable.</p>}
    {pending && <p className="rounded-lg bg-blue-50 p-4 text-blue-900">A payment is awaiting bank settlement. Your current access continues until the new plan is activated.</p>}
    <div className="grid gap-5 md:grid-cols-3">
      {(["free", "pro", "premium"] as const).map(plan => {
        const current = !statusUnavailable && (subscription?.plan ?? "free") === plan;
        const paid = plan !== "free";
        return <section key={plan} className="flex flex-col gap-4 border-t-2 border-blue-200 bg-blue-50/60 p-5">
          <h2 className="text-2xl font-semibold">{paid ? planName[plan] : "Free"}</h2>
          <p><strong className="text-3xl">₹{paid ? priceInPaise(plan, cycle) / 100 : 0}</strong> <span className="text-sm text-slate-600">{paid ? `/ ${cycle === "yearly" ? 365 : 30} days` : "/ ongoing"}</span></p>
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
            <li>{myraDailyLimit[plan]} Myra questions per day</li>
            <li>{paid ? "Unlimited ATS resumes and interview practice" : "1 ATS resume and 2 interview practices per month"}</li>
            <li>{paid ? "Job applications and mentor messaging" : "Browse jobs and internships"}</li>
          </ul>
          {current && <p className="mt-auto text-sm font-semibold text-blue-900">{subscription?.current_period_end && paid ? `Current plan · ends ${new Date(subscription.current_period_end).toLocaleDateString()}` : "Current plan"}</p>}
          {paid && <button type="button" disabled={processing || pending || statusUnavailable || !checkoutAvailable}
            onClick={() => void startCheckout(plan)} className="inline-flex min-h-11 items-center justify-between gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-50">
            {current ? "Extend " : "Choose "}{planName[plan]} <ArrowRight className="size-4" />
          </button>}
        </section>;
      })}
    </div>
    <section aria-label="Payment status" className="space-y-3 border-t border-blue-100 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Payment status</h2>
        <button type="button" onClick={() => void loadPayments()} className="min-h-11 px-3 text-sm font-medium text-blue-800 hover:underline">Refresh status</button>
      </div>
      {statusUnavailable && <p role="alert" className="text-red-700">Payment status is unavailable. Refresh before starting checkout.</p>}
      {!statusUnavailable && payments.length === 0 && <p className="text-slate-600">New Razorpay payments will appear here after capture.</p>}
      <ul className="divide-y divide-blue-100">{payments.map(payment => <li key={payment.payment_id} className="py-3 text-sm">
        <p className="font-semibold">{planName[payment.plan]} · ₹{payment.amount_paise / 100} · {payment.refunded_at ? "Refunded" : payment.confirmed_at ? "Settlement confirmed" : "Awaiting bank settlement"}</p>
        <p className="break-all text-slate-600">{payment.payment_id}</p>
      </li>)}</ul>
    </section>
  </div>;
}
