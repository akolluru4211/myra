import { NextRequest, NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { needsOAuthRestart } from "@/lib/auth/oauth-recovery";
import { sendSignupWelcomeEmail } from "@/lib/email-service";
import { resolvePostSignInDestination, validateRedirectDestination } from "@/lib/auth/redirect-validator";

export const dynamic = "force-dynamic";

function resolvePublicOrigin(req: NextRequest): string {
  const requestUrl = new URL(req.url);
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = req.headers.get("host")?.split(",")[0]?.trim();
  const effectiveHost = forwardedHost || hostHeader;

  if (effectiveHost && !effectiveHost.includes("0.0.0.0")) {
    const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const isLocalHost =
      effectiveHost.startsWith("localhost") ||
      effectiveHost.startsWith("127.0.0.1") ||
      effectiveHost.includes(".localhost");
    const proto = forwardedProto || (isLocalHost ? "http" : "https");
    return `${proto}://${effectiveHost}`;
  }

  return requestUrl.origin;
}

export async function GET(req: NextRequest) {
  const requestUrl = new URL(req.url);
  const code = requestUrl.searchParams.get("code");
  const oauthErrorCode = requestUrl.searchParams.get("error_code");
  const oauthError = requestUrl.searchParams.get("error");
  const oauthErrorDescription = requestUrl.searchParams.get("error_description");
  const rawNextParam = requestUrl.searchParams.get("next") || requestUrl.searchParams.get("redirectUrl");
  const nextParam = validateRedirectDestination(rawNextParam);
  const origin = resolvePublicOrigin(req);

  // Surface provider/Supabase OAuth errors directly if returned on callback
  if (oauthError || needsOAuthRestart(oauthErrorCode)) {
    console.error("[OAuth Callback Provider Error]:", oauthError, oauthErrorDescription);
    const loginUrl = new URL("/auth/login", origin);
    if (needsOAuthRestart(oauthErrorCode)) loginUrl.searchParams.set("error_code", oauthErrorCode!);
    else loginUrl.searchParams.set("error", "Google sign-in couldn’t be completed. Please try again.");
    if (nextParam) loginUrl.searchParams.set("redirectUrl", nextParam);
    return NextResponse.redirect(loginUrl);
  }

  if (code) {
    try {
      const supabaseUrl =
        process.env.NEXT_PUBLIC_SUPABASE_URL ||
        process.env.SUPABASE_URL ||
        "https://wgyscapdywroefsjenno.supabase.co";
      const supabaseKey =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        "sb_publishable_yMDIL5s3D-bmR65upYpUdg_7H_TkXdn";

      const pendingCookies: Array<{ name: string; value: string; options: CookieOptions }> = [];

      const supabase = createServerClient(supabaseUrl, supabaseKey, {
        cookies: {
          get(name: string) {
            return req.cookies.get(name)?.value;
          },
          set(name: string, value: string, options: CookieOptions) {
            pendingCookies.push({ name, value, options });
          },
          remove(name: string, options: CookieOptions) {
            pendingCookies.push({ name, value: "", options });
          },
        },
      });

      // 1. Exchange PKCE authorization code using request cookies (code_verifier)
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error("[OAuth Callback Exchange Error]:", error.message);
        const loginUrl = new URL("/auth/login", origin);
        if (needsOAuthRestart(error.code)) loginUrl.searchParams.set("error_code", error.code!);
        else loginUrl.searchParams.set("error", "Google sign-in couldn’t be completed. Please try again.");
        if (nextParam) loginUrl.searchParams.set("redirectUrl", nextParam);
        return NextResponse.redirect(loginUrl);
      }

      if (data?.session && data.user) {
        const user = data.user;
        const meta = user.user_metadata || {};
        const userName = meta.full_name || meta.name || user.email?.split("@")[0] || "Learner";

        // 2. Fetch or initialize profile using authenticated SSR client
        const { data: existingProfile, error: profileFetchError } = await supabase
          .from("profiles")
          .select("id, onboarding_completed, role, career_stage")
          .eq("id", user.id)
          .maybeSingle();

        if (profileFetchError) {
          console.error("[OAuth Profile Fetch Error]:", profileFetchError.message);
          const loginUrl = new URL("/auth/login", origin);
          loginUrl.searchParams.set("error", "Unable to load student profile. Please retry.");
          if (nextParam) loginUrl.searchParams.set("redirectUrl", nextParam);
          return NextResponse.redirect(loginUrl);
        }

        let onboardingCompleted = existingProfile?.onboarding_completed;
        const userRole = existingProfile?.role || "CLIENT";
        const careerStage = existingProfile?.career_stage || "STUDENT";

        if (!existingProfile) {
          // Initialize new profile for Google user
          try {
            await supabase.from("profiles").upsert({
              id: user.id,
              name: userName,
              display_name: userName,
              email: user.email,
              age_band: "18+",
              role: "CLIENT",
              career_stage: "STUDENT",
              onboarding_completed: false,
              interests: [
                { id: "swe", name: "Software Engineering", category: "Engineering", selfLevel: 0, effectiveLevel: 0 },
                { id: "fullstack", name: "Full Stack Development", category: "Engineering", selfLevel: 0, effectiveLevel: 0 },
              ],
              updated_at: new Date().toISOString(),
            });
            onboardingCompleted = false;

            // Send custom welcome email for first-time Google sign-up
            if (user.email) {
              sendSignupWelcomeEmail({
                email: user.email,
                name: userName,
              }).catch((e) => console.warn("[OAuth Welcome Email Warning]:", e));
            }
          } catch (profileErr) {
            console.warn("[OAuth Profile Insert Note]:", profileErr);
          }
        }

        // 3. Centralized Landing Decision
        const { destination } = resolvePostSignInDestination({
          role: userRole,
          onboardingCompleted: onboardingCompleted ?? false,
          requestedDestination: nextParam,
          careerStage,
        });

        const response = NextResponse.redirect(new URL(destination, origin));

        // 4. Attach Supabase SSR auth cookies + Edworld session cookies to redirect response
        for (const { name, value, options } of pendingCookies) {
          response.cookies.set({ name, value, ...options });
        }

        const isHttps = origin.startsWith("https://") || process.env.NODE_ENV === "production";
        const maxAge = 60 * 60 * 24 * 7; // 7 days
        response.cookies.set("edworld_session", data.session.access_token, {
          path: "/",
          httpOnly: true,
          secure: isHttps,
          sameSite: "lax",
          maxAge,
        });

        response.cookies.set("sb-access-token", data.session.access_token, {
          path: "/",
          httpOnly: true,
          secure: isHttps,
          sameSite: "lax",
          maxAge,
        });

        response.cookies.set("edworld_auth", "true", {
          path: "/",
          httpOnly: false,
          secure: isHttps,
          sameSite: "lax",
          maxAge,
        });

        return response;
      }
    } catch (err: any) {
      console.error("[OAuth Callback Exception]:", err);
      const loginUrl = new URL("/auth/login", origin);
      loginUrl.searchParams.set("error", "Authentication failed. Please try again.");
      if (nextParam) loginUrl.searchParams.set("redirectUrl", nextParam);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Fallback if no code received
  const fallbackUrl = new URL("/auth/login", origin);
  if (nextParam) fallbackUrl.searchParams.set("redirectUrl", nextParam);
  return NextResponse.redirect(fallbackUrl);
}
