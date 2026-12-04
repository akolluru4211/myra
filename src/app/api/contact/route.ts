import { NextRequest, NextResponse } from "next/server";
import { forwardContactInquiry } from "@/lib/email-service";
import { supabase } from "@/lib/supabase";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || `req-${Date.now()}`;
  const log = logger.child({ request_id: requestId, route: "/api/contact", service: "email" });

  // Rate limit: 5 contact submissions per IP per minute to prevent spam
  const ip = getClientIp(req);
  const rl = rateLimit(`contact:${ip}`, { limit: 5, windowMs: 60_000 });
  if (!rl.allowed) {
    log.warn("Contact rate limit exceeded", { ip });
    return NextResponse.json(
      { success: false, error: "Too many submissions. Please wait a moment before trying again." },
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
    const body = await req.json();
    const { name, email, category, message } = body;

    if (!name || !email || !message) {
      return NextResponse.json(
        { success: false, error: "Please provide your name, email, and message." },
        { status: 400 }
      );
    }

    // Forward to office@edworld.co.in
    const delivery = await forwardContactInquiry({
      name: name.trim(),
      email: email.trim(),
      category: category || "General Support",
      message: message.trim(),
      ip: req.headers.get("x-forwarded-for") || undefined,
    });

    if (!delivery.success || !delivery.id) {
      return NextResponse.json({ success: false, error: "Couldn’t deliver your message. Please email office@edworld.co.in." }, { status: 503 });
    }

    // Optionally record in database inquiries table if exists
    try {
      await supabase.from("support_inquiries").insert({
        name: name.trim(),
        email: email.trim(),
        category: category || "General Support",
        message: message.trim(),
        status: "NEW",
        destination_email: "office@edworld.co.in",
      });
    } catch (dbErr) {
      // Non-blocking
    }

    return NextResponse.json({
      success: true,
      message: "Your message has been sent to our team at office@edworld.co.in.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to submit inquiry" },
      { status: 500 }
    );
  }
}
