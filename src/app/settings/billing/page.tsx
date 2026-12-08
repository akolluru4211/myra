"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Code2,
  FileText,
  Layers,
  Mic,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import SubscriptionCard from "@/components/ui/SubscriptionCard";
import AuthGuard from "@/components/auth/AuthGuard";
import { computeSubscriptionExpirySummary } from "@/lib/billing/subscription-expiry";

const COMPARISON_ROWS = [
  { feature: "ATS Resume Builder", starter: "1 Resume", pro: "Unlimited + JD Match", premium: "Unlimited + JD Match" },
  { feature: "AI Mock Interviews", starter: "2 / month", pro: "Unlimited + STAR", premium: "Unlimited + STAR" },
  { feature: "DSA & Coding Sandbox", starter: "Basic", pro: "Full Test Runner", premium: "Full Test Runner" },
  { feature: "Job Board & Applications", starter: "Browse Only", pro: "One-Click + Pipeline", premium: "One-Click + Pipeline" },
  { feature: "EdBuild Team Projects & Evidence", starter: "Included", pro: "Verified Portfolio", premium: "Verified Portfolio" },
  { feature: "AI Career Copilot & Skill Graph", starter: "—", pro: "—", premium: "Included" },
  { feature: "AI LinkedIn Branding Drafts", starter: "—", pro: "—", premium: "Included" },
  { feature: "1:1 Mentor & Network Messaging", starter: "—", pro: "—", premium: "Included" },
];

export default function BillingPage() {
  const { user, subscription, isPro, isPremium, refreshSubscription, downgradeToFree } = useAuth();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);

  const loadBillingStatus = async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/billing/status", { credentials: "include" });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.success) {
          if (Array.isArray(data.paymentHistory)) {
            setPaymentHistory(data.paymentHistory);
          }
          await refreshSubscription();
          return;
        }
      }
      const { data } = await supabase
        .from("payment_history")
        .select("*")
        .eq("user_id", user.uid)
        .order("created_at", { ascending: false });
      if (data) setPaymentHistory(data);
    } catch {}
  };

  useEffect(() => {
    loadBillingStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if ((window as any).Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleUpgrade = async (targetPlan: "pro" | "premium" = "pro") => {
    setIsProcessing(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const orderRes = await fetch("/api/billing/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycle: billingCycle, plan: targetPlan }),
      });

      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData.success || !(orderData.order_id || orderData.orderId)) {
        setActionError(orderData.error || "Unable to initiate payment order. Please try again.");
        setIsProcessing(false);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !(window as any).Razorpay) {
        setActionError("Failed to load Razorpay Checkout. Please check your internet connection or ad blocker.");
        setIsProcessing(false);
        return;
      }

      const razorpayKey = orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      const options = {
        key: razorpayKey,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "EdWorld Co.",
        description: `${targetPlan === "premium" ? "Executive Premium" : "Career Pro"} (${billingCycle === "yearly" ? "Annual" : "Monthly"})`,
        order_id: orderData.order_id || orderData.orderId,
        handler: async function (response: any) {
          try {
            const verifyRes = await fetch("/api/billing/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                cycle: billingCycle,
                plan: targetPlan,
              }),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (verifyRes.ok && verifyData.success) {
              await loadBillingStatus();
              const expiryNote = verifyData?.expiry?.expiryDayLabel
                ? ` Active until ${verifyData.expiry.expiryDayLabel}.`
                : "";
              setActionSuccess(
                `Payment verified! Successfully activated EdWorld Co. ${
                  targetPlan === "premium" ? "Executive Premium" : "Career Pro"
                }.${expiryNote}`
              );
              setTimeout(() => setActionSuccess(null), 6000);
            } else {
              setActionError(verifyData.error || "Payment signature verification failed. Please contact support if charged.");
            }
          } catch (verifyErr: any) {
            setActionError(verifyErr?.message || "Failed to verify payment. Please try again.");
          } finally {
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: function () {
            setIsProcessing(false);
            setActionError("Payment was cancelled. No charges were made.");
          },
        },
        prefill: {
          name: user?.name,
          email: user?.email,
        },
        theme: {
          color: "#2563eb",
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (failureResp: any) {
        const desc =
          failureResp?.error?.description ||
          failureResp?.error?.reason ||
          "Payment failed. Please try another payment method.";
        setActionError(desc);
        setIsProcessing(false);
      });
      rzp.open();
    } catch (err: any) {
      console.error("Upgrade error:", err);
      setActionError(err?.message || "Something went wrong while starting checkout.");
      setIsProcessing(false);
    }
  };

  const handleCancel = async () => {
    if (!user) return;
    setIsProcessing(true);
    setActionError(null);
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.uid }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        await loadBillingStatus();
        setActionSuccess(
          `Subscription scheduled for cancellation. Access remains active until ${
            data.currentPeriodEnd ? new Date(data.currentPeriodEnd).toLocaleDateString() : "end of billing cycle"
          }.`
        );
      } else {
        await downgradeToFree();
        setActionSuccess("Subscription scheduled for cancellation at the end of the billing cycle.");
      }
      setTimeout(() => setActionSuccess(null), 5000);
    } finally {
      setIsProcessing(false);
    }
  };

  const expirySummary = computeSubscriptionExpirySummary({
    plan: subscription?.plan,
    status: subscription?.status,
    activatedAt: subscription?.activatedAt,
    currentPeriodEnd: subscription?.currentPeriodEnd,
  });

  const proPrice = billingCycle === "monthly" ? "₹49" : "₹490";
  const premiumPrice = billingCycle === "monthly" ? "₹99" : "₹990";
  const periodLabel = billingCycle === "monthly" ? "/ month" : "/ year";

  return (
    <AuthGuard requireAuth={true}>
      <div className="w-full text-[#f3d58e] font-sans space-y-8 max-w-7xl mx-auto px-2 sm:px-4 pt-2 pb-16">
        {/* Header */}
        <div className="text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#2b2416] text-[#fae3a3] border border-[#e7bf61]/40 shadow-[0_0_14px_rgba(231,191,97,0.2)]">
            <Zap className="w-3.5 h-3.5 text-[#e7bf61]" /> Plans &amp; Subscriptions
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#fae3a3] [text-shadow:var(--gold-text-glow)]">
            Invest in Your Career Acceleration
          </h1>
          <p className="text-sm text-[#c2a878] max-w-2xl mx-auto">
            Every paid tier unlocks real EdWorld tools immediately after Razorpay payment verification—no lock-in, cancel anytime.
          </p>

          {/* Trust Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[#c2a878]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#151515] border border-[#39352c]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#e7bf61]" />
              UPI, Cards &amp; NetBanking via Razorpay
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#151515] border border-[#39352c]">
              <Sparkles className="w-3.5 h-3.5 text-[#e7bf61]" />
              Instant Verified Activation
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#151515] border border-[#39352c]">
              <Calendar className="w-3.5 h-3.5 text-[#e7bf61]" />
              10-Day Renewal Reminder
            </span>
          </div>

          {/* Billing Cycle Toggle */}
          <div className="inline-flex items-center gap-1.5 p-1 bg-[#151515] border border-[#39352c] rounded-2xl mt-2">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                billingCycle === "monthly"
                  ? "bg-gradient-to-r from-[#fae3a3] to-[#d5a749] text-[#17120a] shadow-[0_0_14px_rgba(231,191,97,0.3)]"
                  : "text-[#c2a878] hover:text-[#fae3a3]"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                billingCycle === "yearly"
                  ? "bg-gradient-to-r from-[#fae3a3] to-[#d5a749] text-[#17120a] shadow-[0_0_14px_rgba(231,191,97,0.3)]"
                  : "text-[#c2a878] hover:text-[#fae3a3]"
              }`}
            >
              <span>Annual Billing</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
                Save ~17%
              </span>
            </button>
          </div>
        </div>

        {/* Notifications */}
        {actionSuccess && (
          <div className="p-4 rounded-2xl bg-[#102016] border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-3 shadow-xs">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div className="p-4 rounded-2xl bg-[#241012] border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Subscription & 10-Day Expiry Countdown Bar */}
        {isPro && (
          <div
            className={`p-5 rounded-3xl border flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-[0_0_24px_rgba(231,191,97,0.12)] ${
              expirySummary.isExpiringSoon
                ? "bg-[#1a1306] border-amber-400/50 text-amber-100"
                : "bg-[#151515] border-[#e7bf61]/40 text-[#f3d58e]"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-gradient-to-r from-[#fae3a3] to-[#d5a749] text-[#17120a]">
                  {isPremium ? "Executive Premium" : "Career Pro"} Active
                </span>
                {expirySummary.daysRemaining !== null && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      expirySummary.isExpiringSoon
                        ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                        : "bg-[#202020] text-[#f3d58e] border border-[#39352c]"
                    }`}
                  >
                    {expirySummary.daysRemaining} {expirySummary.daysRemaining === 1 ? "day" : "days"} remaining
                  </span>
                )}
              </div>
              <div className="text-xs text-[#c2a878] flex flex-wrap items-center gap-x-5 gap-y-1">
                {expirySummary.activatedDateLabel && (
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#c2a878]" />
                    Activated: <strong className="text-[#fae3a3]">{expirySummary.activatedDateLabel}</strong>
                  </span>
                )}
                {expirySummary.expiryDayLabel && (
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#e7bf61]" />
                    Expires on: <strong className="text-[#fae3a3]">{expirySummary.expiryDayLabel}</strong>
                  </span>
                )}
              </div>
              {expirySummary.isExpiringSoon && expirySummary.expiryReminderNote && (
                <p className="text-xs font-semibold text-amber-300 pt-0.5">
                  {expirySummary.expiryReminderNote}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleCancel}
              disabled={isProcessing}
              className="px-4 py-2 rounded-xl border border-[#39352c] bg-[#202020] hover:bg-[#29251b] text-[#f3d58e] text-xs font-bold transition-colors cursor-pointer shrink-0 self-start md:self-center"
            >
              Cancel at Period End
            </button>
          </div>
        )}

        {/* 3-Plan Unified Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {/* 1. STARTER FREE */}
          <SubscriptionCard
            variant="starter"
            badge="FREE FOREVER"
            title="Starter Plan"
            price="₹0"
            period="/ forever"
            description="Essential career tools for students exploring skills, resumes, and team projects."
            features={[
              "1 ATS Resume Template & Export",
              "2 AI Mock Interviews per month",
              "EdBuild Team Projects & Milestones",
              "Browse Jobs, Hackathons & Events",
              "EdMail & Public Portfolio Preview",
            ]}
            buttonText={isPro ? "Included in Your Plan" : "Current Free Plan"}
            isActive={!isPro}
            actionDisabled={isPro}
            unlockedLinks={[
              { label: "Resumes", href: "/resumes" },
              { label: "EdBuild", href: "/edbuild" },
            ]}
          />

          {/* 2. CAREER PRO */}
          <SubscriptionCard
            variant="pro"
            badge="MOST POPULAR"
            title="Career Pro"
            price={proPrice}
            period={periodLabel}
            description="Unlimited interview prep, ATS optimization, DSA practice, and one-click job tracking."
            features={[
              "Unlimited ATS Resumes + JD Skill Matcher",
              "Unlimited Adaptive AI Mock Interviews & STAR Scorecards",
              "One-Click Job Applications & Pipeline Tracker",
              "Full DSA Coding Sandbox & Automated Test Runner",
              "Verified Career Evidence & Shareable Portfolio",
            ]}
            buttonText={`Upgrade to Pro (${proPrice})`}
            isActive={isPro && !isPremium}
            isLoading={isProcessing}
            currentPeriodEnd={isPro && !isPremium ? subscription?.currentPeriodEnd : undefined}
            daysRemaining={isPro && !isPremium ? expirySummary.daysRemaining : null}
            unlockedLinks={[
              { label: "Resumes", href: "/resumes" },
              { label: "Mock Interviews", href: "/interviews" },
              { label: "DSA Sandbox", href: "/dsa" },
            ]}
            onAction={() => handleUpgrade("pro")}
          />

          {/* 3. EXECUTIVE PREMIUM */}
          <SubscriptionCard
            variant="premium"
            badge="BEST VALUE"
            title="Executive Premium"
            price={premiumPrice}
            period={periodLabel}
            description="Complete AI career intelligence: Copilot guidance, skill graphs, LinkedIn branding, and mentor connect."
            features={[
              "Everything in Career Pro (Unlimited)",
              "Personal AI Career Copilot & Skill Gap Analysis",
              "AI LinkedIn Branding & Evidence Post Generator",
              "1:1 Network Direct Messaging & Mentor Connect",
              "Multidimensional Career Readiness Benchmarking",
            ]}
            buttonText={`Upgrade to Premium (${premiumPrice})`}
            isActive={isPremium}
            isLoading={isProcessing}
            currentPeriodEnd={isPremium ? subscription?.currentPeriodEnd : undefined}
            daysRemaining={isPremium ? expirySummary.daysRemaining : null}
            unlockedLinks={[
              { label: "Career Copilot", href: "/career" },
              { label: "Network", href: "/network" },
              { label: "Evidence", href: "/career/evidence" },
            ]}
            onAction={() => handleUpgrade("premium")}
          />
        </div>

        {/* Direct Quick-Launch Tools Strip for Paying Subscribers */}
        {isPro && (
          <div className="rounded-3xl border border-[#39352c] bg-[#151515] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#fae3a3] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#e7bf61]" />
                  <span>Your Unlocked {isPremium ? "Executive Premium" : "Career Pro"} Workspace</span>
                </h2>
                <p className="text-xs text-[#c2a878]">
                  Launch any feature included in your active subscription directly:
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: "ATS Resumes", href: "/resumes", icon: FileText },
                { label: "AI Interviews", href: "/interviews", icon: Mic },
                { label: "DSA Sandbox", href: "/dsa", icon: Code2 },
                { label: "Job Pipeline", href: "/career/applications", icon: Zap },
                { label: "Evidence", href: "/career/evidence", icon: ShieldCheck },
                ...(isPremium
                  ? [{ label: "Career Copilot", href: "/career", icon: Sparkles }]
                  : [{ label: "Network", href: "/network", icon: Users }]),
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#0e0e0e] border border-[#39352c] hover:border-[#e7bf61]/60 hover:shadow-[0_0_14px_rgba(231,191,97,0.16)] text-xs font-bold text-[#f3d58e] transition-all"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="w-3.5 h-3.5 text-[#e7bf61] shrink-0" />
                      <span className="truncate">{tool.label}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#c2a878] shrink-0" />
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Feature Comparison Matrix */}
        <div className="rounded-3xl border border-[#39352c] bg-[#151515] overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-[#39352c] bg-[#101010]">
            <h2 className="text-sm font-extrabold text-[#fae3a3]">Compare Plan Features</h2>
            <p className="text-xs text-[#c2a878]">Transparent breakdown of limits and unlocked tools across tiers.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#39352c] text-[#c2a878] font-mono uppercase text-[10px]">
                  <th className="py-3 px-6">Capability</th>
                  <th className="py-3 px-4">Starter (₹0)</th>
                  <th className="py-3 px-4 text-[#e7bf61]">Career Pro ({proPrice})</th>
                  <th className="py-3 px-4 text-[#fae3a3]">Executive Premium ({premiumPrice})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#39352c]/60">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-[#202020]/60">
                    <td className="py-3 px-6 font-semibold text-[#f3d58e]">{row.feature}</td>
                    <td className="py-3 px-4 text-[#c2a878]">{row.starter}</td>
                    <td className="py-3 px-4 font-semibold text-[#f3d58e]">
                      {row.pro === "—" ? (
                        <span className="text-[#c2a878]/50">—</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#e7bf61] shrink-0" />
                          {row.pro}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#fae3a3]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[#e7bf61] shrink-0" />
                        {row.premium}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment History Log */}
        {paymentHistory.length > 0 && (
          <div className="rounded-3xl bg-[#151515] p-6 border border-[#39352c] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#e7bf61]" />
                <h2 className="text-base font-extrabold text-[#fae3a3]">Payment History</h2>
              </div>
              <span className="text-[11px] font-mono text-[#c2a878]">Razorpay Verified Ledger</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#39352c] text-[10px] font-mono uppercase text-[#c2a878]">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Order / Payment ID</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#39352c]/60 text-xs">
                  {paymentHistory.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-[#202020]/60">
                      <td className="py-3 px-3 text-[#c2a878] font-mono">
                        {item.created_at ? new Date(item.created_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#fae3a3] capitalize">
                        {item.plan || "pro"}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-[#f3d58e]">
                        ₹{item.amount_inr || 49}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#c2a878]">
                        <div>{item.order_id || "—"}</div>
                        {item.payment_id && <div className="text-[10px] text-[#c2a878]/70">{item.payment_id}</div>}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase">
                          {item.status || "success"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
