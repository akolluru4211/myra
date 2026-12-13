export type PaidPlan = "pro" | "premium";
export type BillingCycle = "monthly" | "yearly";
export const planName = { pro: "Pro", premium: "Plus" } as const;
export const myraDailyLimit = { free: 25, pro: 100, premium: 250 } as const;
export function priceInPaise(plan: PaidPlan, cycle: BillingCycle) {
  return (plan === "premium" ? 19900 : 4900) * (cycle === "yearly" ? 10 : 1);
}
