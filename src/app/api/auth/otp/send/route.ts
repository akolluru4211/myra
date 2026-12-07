import { NextRequest, NextResponse } from "next/server";
import { generateAndSendOtp, OtpDeliveryError } from "@/lib/otp-service";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = (ip === "127.0.0.1" || ip === "::1" || process.env.NODE_ENV !== "production") ? 50 : 5;
    const limiter = rateLimit(`otp_send_${ip}`, { limit, windowMs: 60 * 1000 });
    
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "TOO_MANY_REQUESTS", message: "Too many verification requests. Please try again in 1 minute." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const rawIdentifier = body.identifier || body.email;
    const identifier = (typeof rawIdentifier === "string" ? rawIdentifier : "").trim();
    const purpose = body.purpose || "login";

    if (!identifier || (purpose !== "login" && purpose !== "signup")) {
      return NextResponse.json(
        { error: "INVALID_IDENTIFIER", message: "Please provide a valid email address or mobile number." },
        { status: 400 }
      );
    }

    const { success, maskedIdentifier, cooldownSeconds, message } = await generateAndSendOtp(identifier, purpose, ip);

    return NextResponse.json({ success, maskedIdentifier, cooldownSeconds, message }, { status: 200 });
  } catch (err: any) {
    if (err instanceof OtpDeliveryError) {
      return NextResponse.json({ error: "OTP_DELIVERY_UNAVAILABLE", message: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "OTP_SEND_FAILED", message: err?.message || "Failed to dispatch verification code." },
      { status: 400 }
    );
  }
}
