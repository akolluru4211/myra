import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const start = performance.now();
    const authUser = await resolveAuthenticatedUser(req);

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createClient();
    const allowedRoles = ["ADMIN", "SUPER_ADMIN", "FOUNDER", "EXECUTIVE"];
    if (!authUser.isAdmin && !allowedRoles.includes(String(authUser.role).toUpperCase())) {
      return NextResponse.json({ error: "Forbidden: Admin privileges required." }, { status: 403 });
    }

    const authLatency = Math.round(performance.now()-start);
    const now = new Date().toLocaleTimeString();

    // 1. Probe Supabase Postgres DB latency
    const dbStart = performance.now();
    const { data: dbCheck, error: dbErr } = await supabase.from("profiles").select("id").limit(1);
    const dbLatency = Math.round(performance.now() - dbStart);

    // 2. Probe Supabase Storage latency
    const storageStart = performance.now();
    const { data: buckets, error: storageErr } = await supabase.storage.listBuckets();
    const storageLatency = Math.round(performance.now() - storageStart);

    const services = [
      {
        name: "Supabase PostgreSQL Database",
        category: "Database",
        status: dbErr ? "DEGRADED" : "CONNECTED",
        latencyMs: dbLatency,
        details: dbErr ? "Database query failed." : "Profile query completed.",
        lastChecked: now
      },
      {
        name: "Authentication & Identity Layer",
        category: "Auth",
        status: "CONNECTED",
        latencyMs: authLatency,
        details: "This admin session was authenticated.",
        lastChecked: now
      },
      {
        name: "Supabase Storage & Assets",
        category: "Storage",
        status: storageErr ? "DEGRADED" : "CONNECTED",
        latencyMs: storageLatency,
        details: storageErr ? "Could not list storage buckets." : "Bucket listing completed.",
        lastChecked: now
      },
    ];

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      services,
      uptime: Math.floor(process.uptime()),
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0,8) ?? null,
      metrics: {
        totalServices: services.length,
        operationalCount: services.filter(s => s.status === "CONNECTED").length,
        avgDbLatency: dbLatency,

      }
    });
  } catch (err: any) {
    console.error("[System Health API Error]:", err);
    return NextResponse.json({ error: "Failed to run system diagnostics" }, { status: 500 });
  }
}
