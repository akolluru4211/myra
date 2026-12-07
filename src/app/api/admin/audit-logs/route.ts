import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createClient();
    const allowedRoles = ["ADMIN", "SUPER_ADMIN", "FOUNDER", "EXECUTIVE"];
    if (!authUser.isAdmin && !allowedRoles.includes(String(authUser.role).toUpperCase())) {
      return NextResponse.json({ error: "Forbidden: Admin privileges required." }, { status: 403 });
    }

    const { data: logs, error } = await supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.warn("[Admin Audit Logs API note]:", error);
      return NextResponse.json({ success: true, logs: [] });
    }

    const mappedLogs = (logs || []).map((log: any) => ({
      id: log.id,
      actorId: log.actor_id || "System",
      actorRole: log.actor_role || "system",
      action: log.action || "system.event",
      targetType: log.target_type || "resource",
      targetId: log.target_id || "global",
      metadata: log.metadata || {},
      ipAddress: log.ip_address || "127.0.0.1",
      timestamp: log.created_at || log.timestamp || new Date().toISOString()
    }));

    return NextResponse.json({
      success: true,
      logs: mappedLogs,
      totalCount: mappedLogs.length
    });
  } catch (err: any) {
    console.error("[Admin Audit Logs API Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to load audit logs" }, { status: 500 });
  }
}
