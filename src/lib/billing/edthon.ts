import Razorpay from "razorpay";
import { queryDb } from "@/lib/db-server";
import { razorpayCredentials } from "./settlement";

export function gateway() {
  const { key, secret } = razorpayCredentials();
  return new Razorpay({key_id: key, key_secret: secret});
}

type Entry = {id: string; amount: number; link_id: string};
type Link = {id: string; reference_id?: string; status: string; currency?: string;
  amount: number|string; amount_paid: number|string; payments: unknown};

export async function confirmEntry(entry: Entry, link: Link, expectedPayment?: string) {
  if (link.id !== entry.link_id || link.reference_id !== entry.id || link.status !== "paid" ||
      link.currency !== "INR" || Number(link.amount) !== entry.amount || Number(link.amount_paid) !== entry.amount) return false;
  const payments = Array.isArray(link.payments) ? link.payments : [link.payments];
  const id = payments.find(p => p?.payment_id && (!expectedPayment || p.payment_id === expectedPayment))?.payment_id;
  if (!id || !/^pay_[a-zA-Z0-9]+$/.test(id)) return false;
  const payment = await gateway().payments.fetch(id);
  if (payment.id !== id || payment.status !== "captured" || Number(payment.amount_refunded) !== 0 ||
      Number(payment.amount) !== entry.amount || payment.currency !== "INR") return false;
  const result = await queryDb(`update public.edthon_entries set payment_id=$1,registered_at=coalesce(registered_at,now())
    where id=$2 and link_id=$3 and amount=$4 and refunded_at is null and (payment_id is null or payment_id=$1)`,
    [id,entry.id,link.id,entry.amount]);
  return result.rowCount === 1;
}

export async function syncEntry(reference: string, payment?: string) {
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(reference)) return false;
  const {rows:[entry]} = await queryDb("select id,amount,link_id from public.edthon_entries where id=$1", [reference]);
  if (!entry?.link_id) return false;
  return confirmEntry(entry, await gateway().paymentLink.fetch(entry.link_id), payment);
}
