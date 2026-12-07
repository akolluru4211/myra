"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Calendar, ArrowRight, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { computeSubscriptionExpirySummary } from "@/lib/billing/subscription-expiry";

export default function SubscriptionExpiryBanner() {
  const { user, subscription } = useAuth();
  const [dismissed, setDismissed] = useState(false);

  const summary = computeSubscriptionExpirySummary({
    plan: subscription?.plan,
    status: subscription?.status,
    activatedAt: subscription?.activatedAt,
    currentPeriodEnd: subscription?.currentPeriodEnd,
  });

  const todayKey = new Date().toISOString().slice(0, 10);
  const storageKey = user?.uid ? `edworld_expiry_dismiss_${user.uid}_${todayKey}` : null;

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    setDismissed(localStorage.getItem(storageKey) === "1");
  }, [storageKey]);

  if (!user || !summary.isExpiringSoon || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    if (storageKey && typeof window !== "undefined") {
      try {
        localStorage.setItem(storageKey, "1");
      } catch {}
    }
  };

  const dayLabel = summary.daysRemaining === 1 ? "1 day left" : `${summary.daysRemaining} days left`;

  return (
    <div className="mb-4 rounded-2xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-start sm:items-center gap-3">
        <div className="p-2 rounded-xl bg-amber-500/15 text-amber-700 shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
        <div className="text-xs space-y-0.5">
          <p className="font-bold flex flex-wrap items-center gap-2">
            <span>Subscription Renewal Reminder</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 font-mono text-[10px]">
              {dayLabel}
            </span>
          </p>
          <p className="text-amber-900/90 flex items-center gap-1.5 flex-wrap">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>{summary.expiryReminderNote}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        <Link
          href="/settings/billing"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-900 text-white hover:bg-amber-800 text-xs font-bold transition-colors"
        >
          <span>Renew Plan</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
        <button
          onClick={handleDismiss}
          className="p-1.5 rounded-lg text-amber-800 hover:bg-amber-500/15 transition-colors"
          aria-label="Dismiss expiry reminder for today"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
