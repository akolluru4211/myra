import { gateway } from "./edthon";

const amount = 59900;

// The provider enforces unique reference IDs, including during concurrent checkout.
export async function capstoneCheckout(projectId: string, userId: string) {
  const staging = process.env.EDWORLD_ENV === "staging";
  if (staging && !process.env.RAZORPAY_KEY_ID?.startsWith("rzp_test_")) {
    throw new Error("Staging requires Razorpay test credentials");
  }
  const origin = staging ? new URL(process.env.CAPSTONE_STAGING_ORIGIN || "") : new URL("https://www.edworld.co.in");
  if (staging && (origin.protocol !== "https:" || !origin.hostname.endsWith(".vercel.app"))) {
    throw new Error("Invalid staging checkout return address");
  }
  const api = gateway();
  const findLink = async () => {
    const options = { reference_id: projectId, count: 1 };
    return (await api.paymentLink.all(options)).payment_links.find(link => link.reference_id === projectId);
  };
  let link = await findLink();
  if (!link) {
    const request = {
      amount, currency: "INR", accept_partial: false, reference_id: projectId,
      description: "EdProjects capstone report",
      notes: { product: "capstone", userId },
      callback_url: `${origin.origin}/projects/${projectId}?print=1`,
      callback_method: "get"
    };
    try {
      link = await api.paymentLink.create(request as unknown as Parameters<typeof api.paymentLink.create>[0]);
    } catch (error) {
      link = await findLink();
      if (!link) throw error;
    }
  }
  if (link.notes?.product !== "capstone" || link.notes.userId !== userId ||
      Number(link.amount) !== amount || link.currency !== "INR") throw new Error("Checkout mismatch");
  if (link.status === "created" && /^https:\/\/(?:rzp\.io|rzp\.co|rzp\.in|razorpay\.com)\//i.test(link.short_url)) return link.short_url;
  if (link.status !== "paid" || Number(link.amount_paid) !== amount) throw new Error("Payment pending");
  const detail = await api.paymentLink.fetch(link.id);
  const payments = Array.isArray(detail.payments) ? detail.payments : [detail.payments];
  for (const item of payments) {
    if (!item?.payment_id) continue;
    const payment = await api.payments.fetch(item.payment_id);
    if (payment.status === "captured" && payment.currency === "INR" &&
        Number(payment.amount) === amount && Number(payment.amount_refunded) === 0) return null;
  }
  throw new Error("Payment unconfirmed");
}
