import type { NextRequest } from "next/server";

export const googleFlowCookie = "edworld_google_flow";
export const googleNextCookie = "edworld_google_next";

export function resolvePublicOrigin(req: NextRequest): string {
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
