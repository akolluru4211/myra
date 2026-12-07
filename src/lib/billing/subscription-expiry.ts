export const EXPIRY_REMINDER_WINDOW_DAYS = 10;

export interface SubscriptionExpirySummary {
  isActivePaid: boolean;
  isExpired: boolean;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
  activatedDateLabel: string | null;
  expiryDayLabel: string | null;
  expiryReminderNote: string | null;
}

export function formatSubscriptionDateLabel(iso?: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function computeSubscriptionExpirySummary(params: {
  plan?: string | null;
  status?: string | null;
  activatedAt?: string | null;
  currentPeriodEnd?: string | null;
  nowMs?: number;
}): SubscriptionExpirySummary {
  const { plan, status, activatedAt, currentPeriodEnd, nowMs = Date.now() } = params;
  const normalizedPlan = (plan || "free").toLowerCase();
  const isPaidPlan = normalizedPlan === "pro" || normalizedPlan === "premium";
  const planTitle = normalizedPlan === "premium" ? "Executive Premium" : "Career Pro";
  const activatedDateLabel = formatSubscriptionDateLabel(activatedAt);
  const expiryDayLabel = formatSubscriptionDateLabel(currentPeriodEnd);

  if (!isPaidPlan || status !== "active" || !currentPeriodEnd) {
    return {
      isActivePaid: false,
      isExpired: false,
      daysRemaining: null,
      isExpiringSoon: false,
      activatedDateLabel,
      expiryDayLabel,
      expiryReminderNote: null,
    };
  }

  const endMs = new Date(currentPeriodEnd).getTime();
  if (Number.isNaN(endMs)) {
    return {
      isActivePaid: true,
      isExpired: false,
      daysRemaining: null,
      isExpiringSoon: false,
      activatedDateLabel,
      expiryDayLabel: null,
      expiryReminderNote: null,
    };
  }

  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    return {
      isActivePaid: false,
      isExpired: true,
      daysRemaining: 0,
      isExpiringSoon: false,
      activatedDateLabel,
      expiryDayLabel,
      expiryReminderNote: expiryDayLabel
        ? `Your ${planTitle} plan expired on ${expiryDayLabel}. Renew to restore full access.`
        : `Your ${planTitle} plan has expired. Renew to restore full access.`,
    };
  }

  const daysRemaining = Math.ceil(diffMs / (24 * 3600 * 1000));
  const isExpiringSoon = daysRemaining <= EXPIRY_REMINDER_WINDOW_DAYS;
  const dayUnit = daysRemaining === 1 ? "day" : "days";
  const expiryReminderNote = isExpiringSoon
    ? `Reminder: Your ${planTitle} plan expires in ${daysRemaining} ${dayUnit} (${expiryDayLabel}). Renew before ${expiryDayLabel} to keep uninterrupted access.`
    : null;

  return {
    isActivePaid: true,
    isExpired: false,
    daysRemaining,
    isExpiringSoon,
    activatedDateLabel,
    expiryDayLabel,
    expiryReminderNote,
  };
}
