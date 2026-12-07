import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export async function POST(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();
    const user = { id: authUser.userId };

    // Server-Side Age-Band Enforcement: Career Track (18+) Only
    const { data: userProfile } = await supabase
      .from("users")
      .select("id, age_band")
      .eq("id", user.id)
      .maybeSingle();

    if (userProfile && userProfile.age_band !== "18+") {
      return NextResponse.json(
        { error: "Monetization and paid subscriptions are restricted to 18+ Career Track accounts per minor safety policies." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const cycle = body.cycle || "monthly";
    const plan = (body.plan || "pro").toLowerCase();

    // Server-derived plan pricing (paise) unless an explicit valid amount (>= 100 paise) is provided
    let amount = 4900;
    if (body.amount !== undefined) {
      const parsedAmount = Number(body.amount);
      if (!Number.isInteger(parsedAmount) || parsedAmount < 100) {
        return NextResponse.json(
          { error: "Invalid amount. Minimum order amount is 100 paise (₹1)." },
          { status: 400 }
        );
      }
      amount = parsedAmount;
    } else if (plan === "premium") {
      amount = cycle === "yearly" ? 99000 : 9900;
    } else {
      amount = cycle === "yearly" ? 49000 : 4900;
    }

    const currency = typeof body.currency === "string" && body.currency.trim() ? body.currency.trim().toUpperCase() : "INR";
    const receipt =
      typeof body.receipt === "string" && body.receipt.trim()
        ? body.receipt.trim().slice(0, 40)
        : `rcpt_${user.id.substring(0, 8)}_${Date.now()}`;

    const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

    if (!keyId || !keySecret || keyId === "rzp_test_mock_key_id") {
      console.error("[billing/create-order] Razorpay credentials are not configured.");
      return NextResponse.json(
        { error: "Payment gateway is not configured. Please contact support." },
        { status: 500 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    let order;
    try {
      order = await razorpay.orders.create({
        amount,
        currency,
        receipt,
        notes: {
          userId: user.id,
          plan,
          cycle,
        },
      });
    } catch (rzpErr: any) {
      console.error("[Razorpay SDK create order error]:", rzpErr);
      const isAuthFailure = rzpErr?.statusCode === 401 || rzpErr?.error?.description === "Authentication failed";
      return NextResponse.json(
        {
          error: isAuthFailure
            ? "Razorpay API authentication failed. Please verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET."
            : rzpErr?.error?.description || rzpErr?.message || "Failed to create Razorpay order",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      order_id: order.id,
      orderId: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      keyId,
    });
  } catch (error: any) {
    console.error("[Create Order Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to create order" }, { status: 500 });
  }
}
