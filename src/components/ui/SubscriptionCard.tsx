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
          card: "bg-[#0e0c07] text-[#f3d58e] border border-[#e7bf61]/55 shadow-[0_0_32px_rgba(231,191,97,0.16)]",
          badge: "bg-[#e7bf61]/20 text-[#fae3a3] border-[#e7bf61]/40",
          price: "text-[#fae3a3] [text-shadow:0_0_16px_rgba(231,191,97,0.35)]",
          period: "text-[#c2a878]",
          desc: "text-[#c2a878]",
          divider: "border-[#39352c]",
          featText: "text-[#f3d58e]/90",
          check: "text-[#e7bf61]",
          btn: "bg-gradient-to-r from-[#fae3a3] via-[#e7bf61] to-[#d5a749] hover:from-[#fff0c1] hover:to-[#e7bf61] text-[#17120a] font-extrabold shadow-[0_0_20px_rgba(231,191,97,0.35)]",
          activeBox: "bg-[#2b2416]/80 border-[#e7bf61]/35 text-[#fae3a3]",
          icon: <Crown className="w-4 h-4 text-[#e7bf61]" />,
        }
      : variant === "pro"
      ? {
          card: "bg-[#12110e] text-[#f3d58e] border-2 border-[#e7bf61]/70 shadow-[0_0_36px_rgba(231,191,97,0.2)]",
          badge: "bg-[#e7bf61]/15 text-[#fae3a3] border-[#e7bf61]/35",
          price: "text-[#fae3a3] [text-shadow:0_0_14px_rgba(231,191,97,0.3)]",
          period: "text-[#c2a878]",
          desc: "text-[#c2a878]",
          divider: "border-[#39352c]",
          featText: "text-[#f3d58e]/90",
          check: "text-[#e7bf61]",
          btn: "bg-gradient-to-r from-[#fae3a3] via-[#e7bf61] to-[#d5a749] hover:from-[#fff0c1] hover:to-[#e7bf61] text-[#17120a] font-extrabold shadow-[0_0_20px_rgba(231,191,97,0.35)]",
          activeBox: "bg-[#2b2416]/80 border-[#e7bf61]/35 text-[#fae3a3]",
          icon: <Zap className="w-4 h-4 text-[#e7bf61]" />,
        }
      : {
          card: "bg-[#151515] text-[#f3d58e] border border-[#39352c] shadow-sm",
          badge: "bg-[#202020] text-[#c2a878] border-[#39352c]",
          price: "text-[#f3d58e]",
          period: "text-[#c2a878]",
          desc: "text-[#c2a878]",
          divider: "border-[#39352c]",
          featText: "text-[#f3d58e]/85",
          check: "text-[#e7bf61]",
          btn: "bg-[#202020] hover:bg-[#29251b] text-[#f3d58e] border border-[#39352c] font-bold",
          activeBox: "bg-[#202020] border-[#39352c] text-[#f3d58e]",
          icon: <Sparkles className="w-4 h-4 text-[#c2a878]" />,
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
