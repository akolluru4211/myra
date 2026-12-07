import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { generateEvidenceBasedBrandingPosts } from "@/lib/services/career-intelligence-graph";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = createClient();

    const drafts = await generateEvidenceBasedBrandingPosts(authUser.userId, supabase);

    return NextResponse.json({
      success: true,
      drafts
    });
  } catch (err: any) {
    console.error("[Career Branding API Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to generate branding posts" }, { status: 500 });
  }
}
