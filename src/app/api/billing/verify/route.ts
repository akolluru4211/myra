import { recordCapturedPayment, orderIdPattern, paymentIdPattern } from "@/lib/billing/settlement";
import { NextRequest, NextResponse } from "next/server";
import * as crypto from "crypto";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";
import { logger } from "@/lib/logger";

export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || `req-${Date.now()}`;
  const log = logger.child({ request_id: requestId, route: "/api/billing/verify", service: "billing" });

  // Rate limit: 10 payment verification attempts per IP per minute
  const ip = getClientIp(req);
  const rl = rateLimit(`billing-verify:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    log.warn("Billing verify rate limit exceeded", { ip });
    return NextResponse.json(
      { error: "Too many payment requests. Please wait before retrying." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((rl.reset - Date.now()) / 1000)),
          "x-request-id": requestId,
        },
      }
    );
  }

  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = { id: authUser.userId };

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = await req.json().catch(() => ({}));

    if (
      typeof razorpay_order_id !== "string" ||
      !orderIdPattern.test(razorpay_order_id) ||
      typeof razorpay_payment_id !== "string" ||
      !paymentIdPattern.test(razorpay_payment_id) ||
      typeof razorpay_signature !== "string" ||
      !razorpay_signature.trim()
    ) {
      return NextResponse.json(
        { error: "Missing required payment verification fields (razorpay_order_id, razorpay_payment_id, razorpay_signature)." },
        { status: 400 }
      );
    }


    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
    if (!keySecret) {
      // Payment verification is impossible without the real secret key.
      // Never fall back to a mock value — that would allow any signature to pass.
      console.error("[billing/verify] RAZORPAY_KEY_SECRET is not configured.");
      return NextResponse.json(
        { error: "Payment verification is temporarily unavailable. Please contact support." },
        { status: 503 }
      );
    }

    // Strict constant-time HMAC-SHA256 signature verification (prevents timing side-channels)
    const generatedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const genBuf = Buffer.from(generatedSignature, "utf8");
    const sigBuf = Buffer.from(typeof razorpay_signature === "string" ? razorpay_signature : "", "utf8");

    if (genBuf.length !== sigBuf.length || !crypto.timingSafeEqual(genBuf, sigBuf)) {
      return NextResponse.json(
        { error: "Invalid payment signature. Payment verification failed." },
        { status: 400 }
      );
    }

    const payment = await recordCapturedPayment(razorpay_payment_id, razorpay_order_id, user.id);
    if (!payment) {
      return NextResponse.json({ error: "Payment could not be confirmed. Check billing before retrying." }, { status: 409 });
    }
    return NextResponse.json({ success: true, status: "pending_settlement" });
  } catch {
    log.warn("Payment verification unavailable");
    return NextResponse.json({ error: "Verification unavailable. Check billing before retrying." }, { status: 503 });
  }
}
