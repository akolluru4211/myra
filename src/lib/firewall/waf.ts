/**
 * Next.js Edge Web Application Firewall (WAF) & Aegis Sentinel Gateway
 * 
 * Provides real-time request inspection against OWASP Top 10 web injection vectors,
 * autonomous AI scrapers, headless automation frameworks, honeypot decoy probes,
 * and high-frequency velocity floods.
 */

import { NextRequest } from "next/server";
import { 
  evaluateThreat, 
  ThreatVector, 
  SentinelAssessment 
} from "@/lib/security/sentinel-agent";

export interface FirewallResult {
  blocked: boolean;
  statusCode: number;
  threatType?: "SQLI" | "XSS" | "PATH_TRAVERSAL" | "MALICIOUS_BOT" | "AI_CRAWLER" | "HONEYPOT_TRAP" | "RCE" | "SSRF" | "VELOCITY_LIMIT" | "SUSPICIOUS_PAYLOAD";
  threatVector?: ThreatVector;
  riskScore?: number;
  reason?: string;
  matchedPattern?: string;
  assessment?: SentinelAssessment;
}

/**
 * Extracts client IP from NextRequest with multi-proxy fallback
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  const cfConnectingIp = req.headers.get("cf-connecting-ip");
  if (cfConnectingIp) {
    return cfConnectingIp.trim();
  }
  return "127.0.0.1";
}

/**
 * Evaluates an incoming request through the Aegis Sentinel Security Grid
 */
export function evaluateFirewall(req: NextRequest): FirewallResult {
  const url = req.nextUrl;
  const pathname = url.pathname;
  const userAgent = req.headers.get("user-agent") || "";
  const ip = getClientIp(req);
  // Only mask the opaque signature for inspection. The page verifies payment
  // directly with Razorpay against the signed-in student's stored link.
  const searchParams = new URLSearchParams(url.searchParams);
  const checkoutReturn = req.method === "GET" && pathname === "/ed-thon" &&
    searchParams.getAll("razorpay_signature").length === 1 &&
    /^[0-9a-f]{64}$/i.test(searchParams.get("razorpay_signature") ?? "") &&
    searchParams.getAll("razorpay_payment_link_id").length === 1 &&
    /^plink_[A-Za-z0-9]{1,40}$/.test(searchParams.get("razorpay_payment_link_id") ?? "");
  if (checkoutReturn) searchParams.delete("razorpay_signature");

  // Convert searchParams to Record
  const queryObj: Record<string, string> = Object.create(null);
  searchParams.forEach((val, key) => {
    // Recovery tokens are opaque, fixed-length hex. The reset endpoint validates them.
    const isRecoveryToken = req.method === "GET" && pathname === "/auth/reset-password" &&
      key === "token" && /^[a-f0-9]{64}$/.test(val) && searchParams.getAll(key).length === 1;
    // Passport share keys are random hex, not encoded prompts. Only mask the
    // exact field on its consumers, including career form POSTs retaining the
    // generated query string. Ownership/revocation is checked by the handlers.
    const passportConsumer =
      (pathname === "/ed-thon/career" && (req.method === "GET" || req.method === "POST")) ||
      (pathname === "/api/edthon/career" && req.method === "GET");
    const isPassportToken = passportConsumer &&
      key === "share" && /^[a-f0-9]{64}$/.test(val) && searchParams.getAll(key).length === 1;
    queryObj[key] = isRecoveryToken ? "[password reset token]" :
      isPassportToken ? "[passport share token]" : val;
  });

  // Collect request ID
  const requestId = req.headers.get("x-request-id") || `req-${Date.now()}`;

  // Safe decode of query string
  let decodedSearch = "";
  if (url.search) {
    try {
      decodedSearch = decodeURIComponent(checkoutReturn ? searchParams.toString().replace(/\+/g, " ") : url.search);
    } catch {
      decodedSearch = url.search;
    }
  }

  const isPrefetch =
    req.headers.get("next-router-prefetch") === "1" ||
    req.headers.get("purpose") === "prefetch";

  // Evaluate through Sentinel AI Threat Engine
  const assessment = evaluateThreat({
    ip,
    userAgent,
    path: pathname,
    method: req.method,
    query: queryObj,
    bodyText: decodedSearch,
    requestId,
    skipVelocity: isPrefetch,
  });

  if (assessment.blocked) {
    const primaryVector = assessment.threatVectors[0];
    let threatType: FirewallResult["threatType"] = "SUSPICIOUS_PAYLOAD";
    let statusCode = 403;

    if (primaryVector === "HONEYPOT_TRAP") {
      threatType = "HONEYPOT_TRAP";
      statusCode = 403;
    } else if (primaryVector === "AI_AGENT_CRAWLER") {
      threatType = "AI_CRAWLER";
      statusCode = 403;
    } else if (primaryVector === "HEADLESS_AUTOMATION") {
      threatType = "MALICIOUS_BOT";
      statusCode = 403;
    } else if (primaryVector === "VELOCITY_DDOS") {
      threatType = "VELOCITY_LIMIT";
      statusCode = 429;
    } else if (primaryVector === "OWASP_EXPLOIT") {
      const matchStr = assessment.matchedSignatures.join(" ");
      if (matchStr.includes("SQLI")) threatType = "SQLI";
      else if (matchStr.includes("XSS")) threatType = "XSS";
      else if (matchStr.includes("RCE")) threatType = "RCE";
      else if (matchStr.includes("SSRF")) threatType = "SSRF";
      else if (matchStr.includes("PATH_TRAVERSAL")) threatType = "PATH_TRAVERSAL";
      statusCode = 403;
    }

    return {
      blocked: true,
      statusCode,
      threatType,
      threatVector: primaryVector,
      riskScore: assessment.riskScore,
      reason: assessment.primaryReason,
      matchedPattern: assessment.matchedSignatures[0] || "Aegis Threat Signature",
      assessment,
    };
  }

  return {
    blocked: false,
    statusCode: 200,
    assessment,
  };
}
