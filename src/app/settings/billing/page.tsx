"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import { 
  CreditCard, 
  Sparkles, 
  Check, 
  X, 
  Zap, 
  ShieldCheck, 
  ArrowRight, 
  Calendar, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  ExternalLink,
  Crown,
  Smartphone,
  Receipt
} from "lucide-react";
import SubscriptionCard from "@/components/ui/SubscriptionCard";
import Button from "@/components/ui/Button";
import AuthGuard from "@/components/auth/AuthGuard";
import { computeSubscriptionExpirySummary } from "@/lib/billing/subscription-expiry";

export default function BillingPage() {
  const { user, subscription, isPro, refreshSubscription, downgradeToFree } = useAuth();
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
      // 1. Create order on server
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
        name: "Edworld Co",
        description: `${targetPlan === "premium" ? "Premium" : "Pro"} Subscription (${billingCycle === "yearly" ? "Annual" : "Monthly"})`,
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
              setActionSuccess(`Payment verified! Successfully activated Edworld Co ${targetPlan === "premium" ? "Premium" : "Pro"} via Razorpay.${expiryNote}`);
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
          color: "#1b4332",
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (failureResp: any) {
        const desc = failureResp?.error?.description || failureResp?.error?.reason || "Payment failed. Please try another payment method.";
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
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.uid }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccess(data.data.message);
      } else {
        await downgradeToFree();
        setActionSuccess("Subscription scheduled for cancellation at the end of the billing cycle.");
      }
      setTimeout(() => setActionSuccess(null), 5000);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <AuthGuard requireAuth={true}>
      <div className="w-full text-slate-100 font-sans space-y-8 animate-in fade-in duration-200 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20">
        {/* Header */}
          <div className="text-center space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
              <Zap className="w-3.5 h-3.5 text-blue-400" /> Plans &amp; Subscriptions
            </span>
            <h1 className="text-3xl sm:text-4xl font-black font-display text-white tracking-tight">
              Invest in Your Career Acceleration
            </h1>

            {/* Billing Cycle Toggle */}
            <div className="inline-flex items-center gap-2 p-1 bg-[#0C101A] border border-white/10 rounded-2xl shadow-inner mt-4">
              <button
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  billingCycle === "monthly"
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-indigo-500/25"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Monthly Billing
              </button>
              <button
                onClick={() => setBillingCycle("yearly")}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  billingCycle === "yearly"
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-indigo-500/25"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <span>Annual Billing</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
                  Save ~17%
                </span>
              </button>
            </div>
          </div>

          {/* Toast Notification */}
          {actionSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-200 text-xs font-bold flex items-center gap-3 animate-fade-in shadow-xs">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {actionError && (
            <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/30 text-rose-200 text-xs font-bold flex items-center justify-between gap-3 animate-fade-in shadow-xs">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
                <span>{actionError}</span>
              </div>
              <button
                onClick={() => setActionError(null)}
                className="text-rose-300 hover:text-white transition-colors"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Active Subscription Date & 10-Day Expiry Note */}
          {(() => {
            const expirySummary = computeSubscriptionExpirySummary({
              plan: subscription?.plan,
              status: subscription?.status,
              activatedAt: subscription?.activatedAt,
              currentPeriodEnd: subscription?.currentPeriodEnd,
            });
            if (!isPro) return null;
            return (
              <div
                className={`p-5 rounded-3xl border flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-lg ${
                  expirySummary.isExpiringSoon
                    ? "bg-amber-950/40 border-amber-500/40 text-amber-100"
                    : "bg-[#0C101A] border-emerald-500/30 text-slate-100"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {subscription?.plan === "premium" ? "Executive Premium" : "Career Pro"} Active
                    </span>
                    {expirySummary.daysRemaining !== null && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          expirySummary.isExpiringSoon
                            ? "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                            : "bg-white/10 text-slate-200 border border-white/15"
                        }`}
                      >
                        {expirySummary.daysRemaining} {expirySummary.daysRemaining === 1 ? "day" : "days"} remaining
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-5 gap-y-1">
                    {expirySummary.activatedDateLabel && (
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        Activated: <strong className="text-white">{expirySummary.activatedDateLabel}</strong>
                      </span>
                    )}
                    {expirySummary.expiryDayLabel && (
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                        Expires on: <strong className="text-white">{expirySummary.expiryDayLabel}</strong>
                      </span>
                    )}
                  </div>
                  {expirySummary.isExpiringSoon && expirySummary.expiryReminderNote && (
                    <p className="text-xs font-semibold text-amber-300 pt-1">
                      {expirySummary.expiryReminderNote}
                    </p>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {/* 1. FREE STARTER TIER */}
            <div className="tactile-chassis bg-[#0C101A] rounded-3xl p-6 border border-white/10 flex flex-col justify-between space-y-6 shadow-xl">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400">
                    Starter Plan
                  </span>
                  {!isPro && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-200 border border-white/15">
                      Current Plan
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-4xl font-black font-mono text-white">₹0</span>
                  <span className="text-xs text-slate-400 font-medium"> / forever</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed font-normal">
                  Foundational career exploration for students and self-directed learners.
                </p>

                {/* Feature List */}
                <div className="space-y-2.5 pt-3 border-t border-white/10 text-xs text-slate-200">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>1 ATS Resume Version</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>2 AI Mock Interviews / month</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Basic Skills &amp; Growth tracking</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>View-only Job &amp; Internship Board</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <X className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="line-through">One-Click Job Applications</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-500">
                    <X className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="line-through">Mentor Direct Messaging</span>
                  </div>
                </div>
              </div>

              {isPro ? (
                <button
                  onClick={handleCancel}
                  disabled={isProcessing}
                  className="w-full py-2.5 rounded-xl border border-white/15 hover:bg-white/10 text-slate-200 hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel Subscription (End of Period)
                </button>
              ) : (
                <div className="p-2.5 text-center bg-[#0F1422] rounded-xl text-slate-300 text-xs font-semibold border border-white/10">
                  Active Free Plan
                </div>
              )}
            </div>

            {/* 2. CAREER PRO PLAN (₹49) */}
            <SubscriptionCard
              badge="MOST POPULAR"
              title="Career Pro"
              price={billingCycle === "monthly" ? "₹49" : "₹490"}
              period={billingCycle === "monthly" ? "/ month" : "/ year"}
              description="Full-throttle career preparation with unlimited mock sessions, live coding sandbox, and direct recruiter applications."
              features={[
                "Unlimited ATS Resumes + AI Matcher",
                "Unlimited Adaptive Mock Interviews",
                "One-Click Applications to Jobs",
                "Live Coding Sandbox & Test Runner",
                "STAR Behavior Evaluation & Scorecard"
              ]}
              buttonText={isProcessing ? "Processing..." : "Upgrade to Pro (₹49)"}
              isActive={isPro && subscription?.plan === "pro"}
              isLoading={isProcessing}
              currentPeriodEnd={subscription?.plan === "pro" ? subscription?.currentPeriodEnd : undefined}
              daysRemaining={
                subscription?.plan === "pro"
                  ? computeSubscriptionExpirySummary({
                      plan: subscription?.plan,
                      status: subscription?.status,
                      currentPeriodEnd: subscription?.currentPeriodEnd,
                    }).daysRemaining
                  : null
              }
              onAction={() => handleUpgrade("pro")}
              className="w-full max-w-none"
            />

            {/* 3. EXECUTIVE PREMIUM PLAN (₹99) */}
            <SubscriptionCard
              badge="VIP • BEST VALUE"
              title="Executive Premium"
              price={billingCycle === "monthly" ? "₹99" : "₹990"}
              period={billingCycle === "monthly" ? "/ month" : "/ year"}
              description="VIP career acceleration with direct senior engineering referrals and personalized AI appraisal coaching."
              features={[
                "Everything in Pro Tier",
                "1:1 Verified Mentor Connect & Messaging",
                "AI Multi-Persona Group Discussion Studio",
                "Senior Executive Portfolio Showcase",
                "Direct Engineering Referrals Generator",
                "Priority 24/7 Fast-Track Support"
              ]}
              buttonText={isProcessing ? "Processing..." : "Upgrade to Premium (₹99)"}
              isActive={isPro && subscription?.plan === "premium"}
              isLoading={isProcessing}
              currentPeriodEnd={subscription?.plan === "premium" ? subscription?.currentPeriodEnd : undefined}
              daysRemaining={
                subscription?.plan === "premium"
                  ? computeSubscriptionExpirySummary({
                      plan: subscription?.plan,
                      status: subscription?.status,
                      currentPeriodEnd: subscription?.currentPeriodEnd,
                    }).daysRemaining
                  : null
              }
              onAction={() => handleUpgrade("premium")}
              className="w-full max-w-none"
            />
          </div>

          {/* Payment History Log */}
          {paymentHistory.length > 0 && (
            <div className="max-w-4xl mx-auto tactile-chassis bg-[#0C101A] rounded-3xl p-6 border border-white/10 shadow-lg space-y-4">
              <h3 className="text-sm font-bold font-display text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-cyan-400" />
                <span>Payment History &amp; Receipts</span>
              </h3>
              <div className="divide-y divide-white/10">
                {paymentHistory.map(ph => (
                  <div key={ph.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold font-mono text-white">₹{ph.amount_inr} — Plan: {ph.plan.toUpperCase()}</div>
                      <div className="text-[10px] font-mono text-slate-400">Order: {ph.order_id} &bull; Payment: {ph.payment_id}</div>
                    </div>
                    <div className="text-right">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {ph.status}
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5">{new Date(ph.created_at).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Payment Methods & Guarantee Notice */}
          <div className="max-w-4xl mx-auto p-4 rounded-2xl tactile-chassis bg-[#0C101A] border border-white/10 text-xs text-slate-300 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-white">Zero Data Loss Guarantee:</strong> If your subscription lapses, your saved resumes and interview scores remain safe forever.
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400 font-mono">
              <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
              <span>UPI &bull; Google Pay &bull; Cards &bull; NetBanking &bull; Razorpay Secure</span>
            </div>
          </div>
        </div>
      </AuthGuard>
    );
}
