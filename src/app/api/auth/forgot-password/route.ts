import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { queryDb } from "@/lib/db-server";
import { isAuthenticationEmailConfigured, sendEmailNotification } from "@/lib/email-service";
import { renderPasswordResetEmail } from "@/lib/email-templates";
import { getClientIp, rateLimit } from "@/lib/rate-limiter";

export const dynamic = "force-dynamic";

function unavailable() {
  return NextResponse.json({ success: false, error: "Password recovery is temporarily unavailable. Try again later." }, { status: 503 });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ success: false, error: "Please provide a valid email address." }, { status: 400 });
  }
  const limit = rateLimit(`password-recovery:${getClientIp(req)}`, { limit: 8, windowMs: 15 * 60_000 });
  if (!limit.allowed) {
    return NextResponse.json({ success: false, error: "Too many recovery requests. Try again later." }, { status: 429 });
  }

  if (!isAuthenticationEmailConfigured()) return unavailable();

  const accepted = () => NextResponse.json({
    success: true,
    message: "If an account exists for that address, you’ll receive a password reset email.",
  });

  try {
    const { rows } = await queryDb<{ id: string; email: string; name: string | null }>(
      `SELECT u.id, u.email, p.name FROM auth.users u
       LEFT JOIN public.profiles p ON p.id = u.id
       WHERE lower(u.email) = $1 LIMIT 1`, [email]
    );
    const user = rows[0];
    if (!user) return accepted();

    const token = randomBytes(32).toString("hex");
    const hash = createHash("sha256").update(token).digest("hex");
    const localhost = ["localhost", "127.0.0.1", "[::1]"].includes(req.nextUrl.hostname);
    const origin = process.env.NODE_ENV !== "production" && localhost
      ? req.nextUrl.origin : "https://www.edworld.co.in";
    const resetLink = new URL("/auth/reset-password", origin);
    resetLink.searchParams.set("token", token);
    resetLink.searchParams.set("email", user.email);

    await queryDb(
      `INSERT INTO public.password_reset_tokens (user_id, email, token_hash, expires_at, used)
       VALUES ($1, $2, $3, now() + interval '1 hour', false)`, [user.id, user.email, hash]
    );
    const result = await sendEmailNotification({
      to: user.email,
      subject: "Reset your EdWorld Co. account password",
      html: renderPasswordResetEmail({ name: user.name || "Learner", resetLink: resetLink.toString(), expiresIn: "1 hour" }),
      category: "auth",
    });
    if (!result.success) {
      await queryDb("DELETE FROM public.password_reset_tokens WHERE token_hash = $1", [hash]);
      return unavailable();
    }
    // Retire older links only after the new email was accepted.
    await queryDb(
      `UPDATE public.password_reset_tokens SET used = true
        WHERE email = $1 AND NOT used AND expires_at <
          (SELECT expires_at FROM public.password_reset_tokens WHERE token_hash = $2)`, [user.email, hash]
    ).catch(error => console.warn("Could not retire older password reset tokens", error?.code || error?.name));
    return accepted();
  } catch (error) {
    console.error("Password recovery failed", (error as { code?: string })?.code || "unknown");
    return unavailable();
  }
}
