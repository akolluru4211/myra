"use client";
import { useEffect, useState, type FormEvent } from "react";
import { planName, type PaidPlan } from "@/lib/billing/plans";
type Pending = { payment_id: string; amount_paise: number; plan: PaidPlan; captured_at: string };
type RazorpaySettlement = {
  id: string;
  amount_paise: number;
  fees_paise: number;
  tax_paise: number;
  status: string;
  utr: string | null;
  created_at: string | null;
};
const indiaDateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

const endpoint = "/api/admin/billing-settlements";
const field = "mt-1 block w-full rounded-lg border border-slate-300 p-2 text-slate-950";

export default function BillingSettlementsPage() {
  const [payments, setPayments] = useState<Pending[]>([]);
  const [pendingReceipts, setPendingReceipts] = useState<string[]>([]);
  const [razorpaySettlements, setRazorpaySettlements] = useState<RazorpaySettlement[]>([]);
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const capturedAt = payments.find(payment => payment.payment_id === selected)?.captured_at;

  useEffect(() => {
    const updateClock = () => setNow(new Date());
    updateClock();
    const interval = window.setInterval(updateClock, 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setPayments(data.payments || []);
          setPendingReceipts(data.pendingReceipts || []);
          setRazorpaySettlements(data.razorpaySettlements || []);
        }
      } catch {
        if (!controller.signal.aborted) setMessage("Unable to load pending payments.");
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: selected, date: data.get("date"), utr: String(data.get("utr") || "").trim(), bankCreditConfirmed: data.has("confirmed") }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Unable to confirm settlement.");
      setPayments(previous => previous.filter(payment => payment.payment_id !== selected));
      setSelected("");
      form.reset();
      if (!result.receiptsAccepted) setPendingReceipts(previous => previous.includes(selected) ? previous : [...previous, selected]);
      setMessage(result.receiptsAccepted ? "Plan active. Resend accepted the receipt emails." : "Plan active. A receipt email is pending.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to confirm settlement.");
    } finally {
      setBusy(false);
    }
  }

  async function retryReceipt(paymentId: string) {
    setBusy(true);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_receipts", paymentId }) });
      if (!res.ok) throw new Error();
      setPendingReceipts(previous => previous.filter(id => id !== paymentId));
      setMessage("Resend accepted the remaining receipt emails.");
    } catch {
      setMessage("Receipt email is still pending. Try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mx-auto max-w-3xl space-y-6 text-slate-950">
    <header>
      <h1 className="text-3xl font-semibold">Billing settlements</h1>
      {now && <p className="mt-2 text-sm text-slate-600"><time dateTime={now.toISOString()}>{indiaDateTime.format(now)} IST</time></p>}
      <p className="mt-2 text-slate-600">Match the UTR in Razorpay to the credit on the EdWorld bank statement before activating access.</p>
    </header>
    <p className="text-sm text-slate-600">
      Manage the bank account that receives payouts in the{" "}
      <a href="https://dashboard.razorpay.com/" target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 underline">
        Razorpay Dashboard
      </a>. Open your account profile and look for Settlement Account Details.
    </p>
    <form onSubmit={confirm}>
      <fieldset disabled={busy} className="space-y-4">
        <label className="block">Captured payment
          <select className={field} required value={selected} onChange={event => setSelected(event.target.value)}>
            <option value="">{payments.length ? "Choose a payment" : "No pending payments"}</option>
            {payments.map(payment => <option key={payment.payment_id} value={payment.payment_id}>{planName[payment.plan]} · ₹{payment.amount_paise / 100} · {payment.payment_id}</option>)}
          </select>
        </label>
        {capturedAt && <p className="text-sm text-slate-600">
          Payment captured <time dateTime={capturedAt}>{indiaDateTime.format(new Date(capturedAt))} IST</time>
        </p>}
        <label className="block">Razorpay settlement report date<input className={field} type="date" name="date" required /></label>
        <label className="block">Bank statement UTR<input className={field} name="utr" required maxLength={64} /></label>
        <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="confirmed" required />I verified the matching credit on the EdWorld bank statement.</label>
        <button className="rounded-lg bg-blue-700 px-4 py-3 text-white disabled:opacity-50" disabled={!selected}>{busy ? "Checking settlement…" : "Confirm credit and activate plan"}</button>
      </fieldset>
    </form>
    {message && <p role="status">{message}</p>}
    {pendingReceipts.length > 0 && <section className="space-y-2 border-t border-blue-100 pt-4">
      <h2 className="font-semibold">Pending receipt emails</h2>
      <ul>{pendingReceipts.map(id => <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-1">
        <span className="break-all text-sm">{id}</span>
        <button type="button" disabled={busy} className="min-h-11 text-blue-700 hover:underline" onClick={() => void retryReceipt(id)}>Retry email</button>
      </li>)}</ul>
    </section>}
    <section className="space-y-3 border-t border-slate-200 pt-6">
      <div>
        <h2 className="text-lg font-semibold">Recent Razorpay Bank Settlements</h2>
        <p className="text-xs text-slate-600">Standard cycle: T+2 working days (domestic) / T+7 working days (international). Net settled = Payment - Fees - GST.</p>
      </div>
      {razorpaySettlements.length === 0 ? (
        <p className="text-sm text-slate-500">No Razorpay settlements recorded yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-mono uppercase text-[10px]">
              <tr>
                <th className="py-2.5 px-3">Settlement ID</th>
                <th className="py-2.5 px-3">UTR</th>
                <th className="py-2.5 px-3">Net Settled</th>
                <th className="py-2.5 px-3">Fees + Tax</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {razorpaySettlements.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-3 font-mono">{s.id}</td>
                  <td className="py-2.5 px-3 font-mono">{s.utr || "—"}</td>
                  <td className="py-2.5 px-3 font-mono font-semibold">₹{(s.amount_paise / 100).toFixed(2)}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">₹{((s.fees_paise + s.tax_paise) / 100).toFixed(2)}</td>
                  <td className="py-2.5 px-3 uppercase font-mono">{s.status}</td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {s.created_at ? indiaDateTime.format(new Date(s.created_at)) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  </div>;
}
