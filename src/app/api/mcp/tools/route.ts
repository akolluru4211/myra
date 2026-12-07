import { NextRequest, NextResponse } from "next/server";
import { getAvailableTools } from "@/lib/mcp/engine";
import { verifyUserRole } from "@/lib/server-role-guard";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    const userId = authUser?.userId || null;
    let verifiedRole = authUser?.role ? String(authUser.role) : "CLIENT";

    if (userId) {
      const roleCheck = await verifyUserRole(userId, [
        "CLIENT", "EMPLOYEE", "HR", "FOUNDER", "EXECUTIVE", "TEACHER", "COLLEGE_ADMIN", "PLACEMENT_OFFICER", "ADMIN", "SUPER_ADMIN"
      ]);
      if (roleCheck.user?.role) {
        verifiedRole = String(roleCheck.user.role);
      }
    }

    // Return strictly authorized tools for the user's role
    const tools = getAvailableTools(verifiedRole);

    return NextResponse.json({
      success: true,
      role: verifiedRole,
      count: tools.length,
      tools
    });
  } catch (err: any) {
    console.error("[MCP Tools API Exception]:", err);
    return NextResponse.json(
      { success: false, error: `Internal Error: ${err.message}` },
      { status: 500 }
    );
  }
}
