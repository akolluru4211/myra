"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { formatSubscriptionDateLabel } from "@/lib/billing/subscription-expiry";

export interface UnlockedToolLink {
  label: string;
  href: string;
}

export interface SubscriptionCardProps {
  variant?: "starter" | "pro" | "premium";
  badge?: string;
  title: string;
  price: string;
  period?: string;
  description: string;
  features?: string[];
  buttonText: string;
  isPopular?: boolean;
  isActive?: boolean;
  isLoading?: boolean;
  currentPeriodEnd?: string;
  daysRemaining?: number | null;
  unlockedLinks?: UnlockedToolLink[];
  onAction?: () => void;
  actionDisabled?: boolean;
  className?: string;
}

export const SubscriptionCard: React.FC<SubscriptionCardProps> = ({
  variant = "pro",
  badge = "MOST POPULAR",
  title = "Career Pro",
  price = "₹49",
  period = "/ month",
  description = "Full-throttle career preparation with unlimited mock sessions and direct recruiter applications.",
  features = [],
  buttonText = "Upgrade to Pro",
  isActive = false,
  isLoading = false,
  currentPeriodEnd,
  daysRemaining = null,
  unlockedLinks = [],
  onAction,
  actionDisabled = false,
  className = "",
}) => {
  const expiryLabel = formatSubscriptionDateLabel(currentPeriodEnd);
  const isExpiringSoon = daysRemaining !== null && daysRemaining <= 10;

  const palette =
    variant === "premium"
      ? {
          card: "bg-brand-wash text-foreground border border-border/55 shadow-[0_0_32px_rgba(231,191,97,0.16)]",
          badge: "bg-brand-wash/20 text-foreground border-border/40",
          price: "text-foreground [text-shadow:0_0_16px_rgba(231,191,97,0.35)]",
          period: "text-foreground",
          desc: "text-foreground",
          divider: "border-border",
          featText: "text-foreground/90",
          check: "text-foreground",
          btn: "bg-gradient-to-r from-brand-wash via-brand-wash to-brand-wash hover:from-brand-wash hover:to-brand-wash text-foreground font-extrabold shadow-[0_0_20px_rgba(231,191,97,0.35)]",
          activeBox: "bg-brand-wash/80 border-border/35 text-foreground",
          icon: <Crown className="w-4 h-4 text-brand" />,
        }
      : variant === "pro"
      ? {
          card: "bg-brand-wash text-foreground border-2 border-border/70 shadow-[0_0_36px_rgba(231,191,97,0.2)]",
          badge: "bg-brand-wash/15 text-foreground border-border/35",
          price: "text-foreground [text-shadow:0_0_14px_rgba(231,191,97,0.3)]",
          period: "text-foreground",
          desc: "text-foreground",
          divider: "border-border",
          featText: "text-foreground/90",
          check: "text-foreground",
          btn: "bg-gradient-to-r from-brand-wash via-brand-wash to-brand-wash hover:from-brand-wash hover:to-brand-wash text-foreground font-extrabold shadow-[0_0_20px_rgba(231,191,97,0.35)]",
          activeBox: "bg-brand-wash/80 border-border/35 text-foreground",
          icon: <Zap className="w-4 h-4 text-brand" />,
        }
      : {
          card: "bg-brand-wash text-foreground border border-border shadow-sm",
          badge: "bg-brand-wash text-foreground border-border",
          price: "text-foreground",
          period: "text-foreground",
          desc: "text-foreground",
          divider: "border-border",
          featText: "text-foreground/85",
          check: "text-foreground",
          btn: "bg-brand-wash hover:bg-brand-wash text-foreground border border-border font-bold",
          activeBox: "bg-brand-wash border-border text-foreground",
          icon: <Sparkles className="w-4 h-4 text-brand" />,
        };

  return (
    <div
      className={`rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all ${palette.card} ${className}`}
    >
      <div className="space-y-5">
        {/* Top Badge & Title */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {palette.icon}
            <span className="text-sm font-extrabold tracking-tight">{title}</span>
          </div>
          {isActive ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
              Active Plan
            </span>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase border ${palette.badge}`}
            >
              {badge}
            </span>
          )}
        </div>

        {/* Price */}
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className={`text-4xl font-black font-mono tracking-tight ${palette.price}`}>
              {price}
            </span>
            <span className={`text-xs font-medium ${palette.period}`}>{period}</span>
          </div>
          <p className={`mt-2 text-xs leading-relaxed ${palette.desc}`}>{description}</p>
        </div>

        {/* Features */}
        {features.length > 0 && (
          <div className={`space-y-2.5 pt-4 border-t text-xs ${palette.divider}`}>
            {features.map((feat, idx) => (
              <div key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${palette.check}`} />
                <span className={`leading-snug ${palette.featText}`}>{feat}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer / CTA */}
      <div className="pt-6 mt-6">
        {isActive ? (
          <div className={`p-3.5 rounded-2xl border text-xs space-y-2 ${palette.activeBox}`}>
            <p className="font-bold flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{variant === "starter" ? "Current Free Plan" : "Razorpay Verified Active"}</span>
            </p>
            {expiryLabel && (
              <p
                className={`text-[11px] flex items-center justify-center gap-1.5 text-center ${
                  isExpiringSoon ? "text-amber-600 font-semibold" : "opacity-80"
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Expires {expiryLabel}
                  {daysRemaining !== null
                    ? ` (${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} left)`
                    : ""}
                </span>
              </p>
            )}
            {unlockedLinks.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center justify-center gap-1.5">
                {unlockedLinks.map((lnk) => (
                  <Link
                    key={lnk.href + lnk.label}
                    href={lnk.href}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/10 hover:bg-black/20 text-[11px] font-semibold transition-colors"
                  >
                    <span>{lnk.label}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onAction}
            disabled={isLoading || actionDisabled}
            className={`w-full py-3 px-4 rounded-2xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${palette.btn}`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <span>{buttonText}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default SubscriptionCard;
