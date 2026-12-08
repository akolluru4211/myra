import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { synthesizeDeveloperEvidence } from "@/lib/services/social-integrations";
import { getIntegrationSession } from "@/lib/services/connected-accounts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { userId } = await getIntegrationSession(req);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: User ID required" }, { status: 401 });
    }

    // Retrieve user's connected accounts
    const { rows: accounts } = await queryDb(
      `SELECT * FROM public.connected_accounts WHERE user_id = $1`,
      [userId]
    );

    let githubData = null;
    let leetcodeData = null;
    let linkedinData = null;

    (accounts || []).forEach((acc: any) => {
      if (acc.provider === "GITHUB" && acc.synced_data?.github) githubData = acc.synced_data.github;
      if (acc.provider === "LEETCODE" && acc.synced_data?.leetcode) leetcodeData = acc.synced_data.leetcode;
      if (acc.provider === "LINKEDIN" && acc.synced_data?.linkedin) linkedinData = acc.synced_data.linkedin;
    });

    const evidenceProfile = synthesizeDeveloperEvidence(
      userId,
      githubData,
      leetcodeData,
      linkedinData
    );

    return NextResponse.json({
      success: true,
      data: evidenceProfile
    });
  } catch (err: any) {
    console.error("[Developer Evidence Route Error]:", err);
    return NextResponse.json({ error: "Failed to synthesize developer evidence" }, { status: 500 });
  }
}
