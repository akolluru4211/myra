import { Resend } from "resend";
import { queryDb } from "@/lib/db-server";
import { DEFAULT_FROM_EMAIL, OFFICE_REPLY_TO, PRIMARY_ADMIN_EMAIL } from "@/lib/email-service";
import { planName, type PaidPlan } from "./plans";

type ReceiptPayment = {
  plan: PaidPlan;
  amount_paise: number;
  student_email: string | null;
  finance_receipt_id: string | null;
  student_receipt_id: string | null;
};

export async function sendSettlementReceipts(paymentId: string): Promise<boolean> {
  try {
    const { rows } = await queryDb<ReceiptPayment>(`SELECT q.plan, q.amount_paise,
      q.finance_receipt_id, q.student_receipt_id, au.email AS student_email
      FROM public.billing_settlement_queue q LEFT JOIN auth.users au
        ON au.id = q.user_id AND au.email_confirmed_at IS NOT NULL
      WHERE q.payment_id = $1 AND q.confirmed_at IS NOT NULL AND q.refunded_at IS NULL`, [paymentId]);
    const payment = rows[0];
    if (!payment) return false;
    if (payment.finance_receipt_id && (payment.student_receipt_id || !payment.student_email)) return true;
    const key = process.env.RESEND_API_KEY;
    if (!key) return false;

    const resend = new Resend(key);
    const summary = `EdWorld ${planName[payment.plan]} · ₹${(payment.amount_paise / 100).toFixed(2)}\nPayment reference: ${paymentId}`;
    const targets = [
      {
        column: "finance_receipt_id", saved: payment.finance_receipt_id,
        to: process.env.BILLING_FINANCE_EMAIL || PRIMARY_ADMIN_EMAIL, key: "finance",
        subject: "EdWorld bank settlement confirmed",
        text: `Bank credit was confirmed and the paid plan was activated.\n\n${summary}`,
      },
      {
        column: "student_receipt_id", saved: payment.student_receipt_id,
        to: payment.student_email, key: "student",
        subject: `Your EdWorld ${planName[payment.plan]} plan is active`,
        text: `Your payment settled and your paid access is active.\n\n${summary}\n\nView your plan in EdWorld under Settings → Billing.`,
      },
    ] as const;

    const results = await Promise.allSettled(targets.map(async target => {
      if (target.saved || !target.to) return;
      const { data, error } = await resend.emails.send({
        from: DEFAULT_FROM_EMAIL, replyTo: OFFICE_REPLY_TO, to: target.to, subject: target.subject, text: target.text,
      }, { idempotencyKey: `edworld-settlement/${target.key}/${paymentId}` });
      if (error || !data?.id) throw new Error("Resend did not accept the receipt.");
      await queryDb(`UPDATE public.billing_settlement_queue SET ${target.column} = $2 WHERE payment_id = $1`, [paymentId, data.id]);
    }));
    return results.every(result => result.status === "fulfilled");
  } catch {
    return false;
  }
}
