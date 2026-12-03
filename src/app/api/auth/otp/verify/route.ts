import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { invalidateSession, verifyOtp } from "@/lib/otp-service";
import { rateLimit, getClientIp } from "@/lib/rate-limiter";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = (ip === "127.0.0.1" || ip === "::1" || process.env.NODE_ENV !== "production") ? 50 : 10;
    const limiter = rateLimit("otp_verify_" + ip, { limit, windowMs: 60 * 1000 });
    
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: "TOO_MANY_REQUESTS", message: "Too many code attempts. Please wait 1 minute before trying again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const rawIdentifier = body.identifier || body.email;
    const identifier = (typeof rawIdentifier === "string" ? rawIdentifier : "").trim();
    const rawCode = body.code || body.otp;
    const code = (typeof rawCode === "string" || typeof rawCode === "number" ? String(rawCode) : "").trim();
    const purpose = body.purpose || "login";
    const metaData = body.metaData || {
      name: body.name,
      dob: body.dob,
      careerStage: body.careerStage,
      gradeLevel: body.gradeLevel,
    };

    if (!identifier || !code || purpose !== "login") {
      return NextResponse.json(
        { error: "MISSING_FIELDS", message: "Provide an email and its sign-in code." },
        { status: 400 }
      );
    }

    const result = await verifyOtp(identifier, code, purpose, metaData);

    if (result.status === "SUSPENDED") {
      return NextResponse.json(
        { error: "ACCOUNT_SUSPENDED", message: "Your account is temporarily suspended. Please contact EdWorld support." },
        { status: 403 }
      );
    }

    if (process.env.NODE_ENV === "production" && identifier.includes("@")) {
      const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
      const unavailable = () => NextResponse.json({
        error: "SESSION_SETUP_FAILED",
        message: "Unable to save your sign-in session. Request a new code and try again.",
      }, { status: 503 });
      invalidateSession(result.token);
      if (!url || !key) return unavailable();

      try {
        const admin = createSupabaseClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data, error } = await admin.auth.admin.generateLink({
          type: "magiclink",
          email: result.user.email,
        });
        if (error || data.user?.id !== result.user.uid || !data.properties?.hashed_token) {
          return unavailable();
        }
        const supabase = createClient();
        const { data: auth, error: sessionError } = await supabase.auth.verifyOtp({
          type: "magiclink",
          token_hash: data.properties.hashed_token,
        });
        if (sessionError || auth.user?.id !== result.user.uid || !auth.session) return unavailable();

        const response = NextResponse.json({
          success: true,
          user: result.user,
          profile: result.user,
          role: result.role,
          status: result.status,
          redirectUrl: result.redirectUrl,
          redirectTo: result.redirectUrl,
        });
        response.cookies.set("edworld_auth", "true", {
          secure: true,
          sameSite: "lax",
          maxAge: 30 * 24 * 60 * 60,
          path: "/",
        });
        response.cookies.delete("edworld_session");
        response.cookies.delete("sb-access-token");
        return response;
      } catch {
        return unavailable();
      }
    }

    const response = NextResponse.json({
      success: true,
      user: result.user,
      profile: result.user,
      role: result.role,
      status: result.status,
      token: result.token,
      sessionToken: result.token,
      redirectUrl: result.redirectUrl,
      redirectTo: result.redirectUrl,
    }, { status: 200 });

    if (result.token) {
      response.cookies.set("edworld_session", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60,
        path: "/",
      });
      response.cookies.set("edworld_auth", "true", {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60,
        path: "/",
      });
    }

    return response;
  } catch (err: any) {
    if (err?.code === "ACCOUNT_SUSPENDED" || err?.message?.toLowerCase().includes("suspended")) {
      return NextResponse.json(
        { error: "ACCOUNT_SUSPENDED", message: "Your account is temporarily suspended. Please contact EdWorld support." },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { error: "OTP_VERIFY_FAILED", message: err?.message || "Invalid or expired verification code." },
      { status: 400 }
    );
  }
}
