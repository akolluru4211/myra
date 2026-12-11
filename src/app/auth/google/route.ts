import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { googleFlowCookie, googleNextCookie, resolvePublicOrigin } from "@/lib/auth/oauth-request";
import { validateRedirectDestination } from "@/lib/auth/redirect-validator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = resolvePublicOrigin(request);
  const next = validateRedirectDestination(request.nextUrl.searchParams.get("next"));
  const login = new URL("/auth/login", origin);
  if (next) login.searchParams.set("redirectUrl", next);
  login.searchParams.set("error", "Google sign-in could not start. Please try again.");
  const response = NextResponse.redirect(login);
  response.headers.set("Cache-Control", "no-store");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL("/auth/callback", origin).href,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url || !data.flowId) return response;

  const cookieOptions = {
    path: "/",
    maxAge: 600,
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax" as const,
  };
  response.cookies.set(googleFlowCookie, data.flowId, cookieOptions);
  response.cookies.set(googleNextCookie, next ?? "", cookieOptions);
  response.headers.set("Location", data.url);
  return response;
}
