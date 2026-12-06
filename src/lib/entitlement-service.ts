import { supabase } from "./supabase.ts";
import { queryDb } from "./db-server.ts";
import { myraDailyLimit } from "./billing/plans.ts";

export type EntitlementAction = "create_resume" | "start_mock_interview" | "live_voice_interview" | "apply_to_job" | "mentor_messaging" | "ask_myra";

export interface EntitlementCheckResult {
  allowed: boolean;
  plan: "free" | "pro";
  status: "active" | "past_due" | "cancelled" | "lapsed";
  currentCount?: number;
  limit?: number;
  reason?: string;
  reservationId?: string;
  resetTime?: string;
  unavailable?: boolean;
  retryable?: boolean;
}

export interface EntitlementReservationResult {
  allowed: boolean;
  plan: "free" | "pro";
  status: "active" | "past_due" | "cancelled" | "lapsed";
  currentCount?: number;
  limit?: number;
  reason?: string;
  reservationId?: string;
  resetTime?: string;
  unavailable?: boolean;
  retryable?: boolean;
}

/**
 * Centralized Single Source of Truth for Feature Entitlements
 */
export async function checkEntitlement(
  userId: string,
  action: EntitlementAction
): Promise<EntitlementCheckResult> {
  if (!userId) {
    return {
      allowed: false,
      plan: "free",
      status: "lapsed",
      reason: "Authentication required."
    };
  }

  const subData = (await queryDb(
    `SELECT s.plan, s.status, s.current_period_end FROM public.subscriptions s WHERE s.user_id = $1
      AND NOT EXISTS (SELECT 1 FROM public.billing_settlement_queue q WHERE q.payment_id = s.razorpay_payment_id AND q.refunded_at IS NOT NULL)`, [userId]
  )).rows[0];
  const paidPlan = (subData?.plan === "pro" || subData?.plan === "premium") &&
    subData.status === "active" && Date.parse(subData.current_period_end) > Date.now()
    ? subData.plan as "pro" | "premium" : null;

  if (paidPlan && action !== "ask_myra") {
    return { allowed: true, plan: "pro", status: "active" };
  }

  const currentPlan = paidPlan ? "pro" : "free";
  const currentStatus = paidPlan || !subData ? "active" : "lapsed";

  switch (action) {
    case "create_resume": {
      const { count } = await supabase
        .from("resumes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      const resumeCount = count || 0;
      if (resumeCount >= 1) {
        return {
          allowed: false,
          plan: currentPlan,
          status: currentStatus,
          currentCount: resumeCount,
          limit: 1,
          reason: "You've used your 1 free resume on the Free plan — upgrade to Pro for unlimited resumes."
        };
      }
      return { allowed: true, plan: currentPlan, status: currentStatus, currentCount: resumeCount, limit: 1 };
    }

    case "live_voice_interview":
    case "start_mock_interview": {
      // Calculate start of current month in UTC
      const now = new Date();
      const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

      const { count } = await supabase
        .from("interview_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", startOfMonth.toISOString());

      const interviewCount = count || 0;
      if (interviewCount >= 2) {
        return {
          allowed: false,
          plan: currentPlan,
          status: currentStatus,
          currentCount: interviewCount,
          limit: 2,
          reason: "You've used your 2 free interviews this month — upgrade to Pro for unlimited practice."
        };
      }
      return { allowed: true, plan: currentPlan, status: currentStatus, currentCount: interviewCount, limit: 2 };
    }

    case "apply_to_job": {
      return {
        allowed: false,
        plan: currentPlan,
        status: currentStatus,
        reason: "Applying to verified industry jobs requires an active Career Pro subscription. Free plan is view-only."
      };
    }

    case "mentor_messaging": {
      return {
        allowed: false,
        plan: currentPlan,
        status: currentStatus,
        reason: "Direct 1:1 mentor messaging requires an active Career Pro subscription."
      };
    }

    case "ask_myra": {
      // Free plan gets up to 25 interactions per day
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      const tomorrow = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

      const { rows } = await queryDb<{ count: number }>(
        `SELECT count(*)::integer AS count FROM public.myra_interactions
          WHERE user_id = $1 AND feature_context = 'ask_myra' AND created_at >= $2`,
        [userId, todayStart.toISOString()]
      );
      const queryCount = rows[0].count;
      const dailyLimit = myraDailyLimit[paidPlan ?? "free"];
      if (queryCount >= dailyLimit) {
        return {
          allowed: false,
          plan: currentPlan,
          status: currentStatus,
          currentCount: queryCount,
          limit: dailyLimit,
          resetTime: tomorrow.toISOString(),
          reason: `You have reached your daily limit of ${dailyLimit} Myra questions.`
        };
      }
      return { allowed: true, plan: currentPlan, status: currentStatus, currentCount: queryCount, limit: dailyLimit, resetTime: tomorrow.toISOString() };
    }

    default:
      return { allowed: true, plan: currentPlan, status: currentStatus };
  }
}

/**
 * Reserves a usage entitlement slot before initiating external provider or model calls.
 * If provider execution fails, caller can rollback using rollbackEntitlementReservation.
 */
export async function reserveEntitlement(
  userId: string,
  action: EntitlementAction
): Promise<EntitlementReservationResult> {
  if (!userId) {
    return {
      allowed: false,
      plan: "free",
      status: "lapsed",
      reason: "Authentication required."
    };
  }

  if (process.env.NODE_ENV === "development" && !(process.env.DATABASE_URL || process.env.POSTGRES_URL)) {
    return {
      allowed: false,
      plan: "free",
      status: "active",
      unavailable: true,
      retryable: false,
      reason: "Myra needs a database connection on localhost. Add DATABASE_URL or POSTGRES_URL to .env.local, then restart the dev server.",
    };
  }

  try {
    const check = await checkEntitlement(userId, action);
    if (!check.allowed) {
      return check;
    }

    if (action === "ask_myra") {
      const { rows } = await queryDb<{ id: string }>(
        `INSERT INTO public.myra_interactions (user_id, feature_context, model_version, status)
         VALUES ($1, 'ask_myra', 'pending', 'reserved') RETURNING id`, [userId]
      );
      const reservationId = rows[0].id;

      return {
        ...check,
        allowed: true,
        reservationId,
      };
    }

    return check;
  } catch (err: any) {
    return {
      allowed: false,
      plan: "free",
      status: "active",
      unavailable: true,
      reason: "Entitlement service is temporarily unavailable."
    };
  }
}

/**
 * Rolls back an unused or failed entitlement reservation.
 */
export async function rollbackEntitlementReservation(reservationId?: string | null): Promise<void> {
  if (!reservationId) return;
  try {
    await queryDb("DELETE FROM public.myra_interactions WHERE id = $1 AND status = 'reserved'", [reservationId]);
  } catch (err) {
    console.warn("[Entitlement Rollback Warning]:", err);
  }
}
