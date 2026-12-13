import { NextRequest, NextResponse } from "next/server";
import { 
  generateCareerRoadmap, 
  getActiveCareerRoadmap, 
  toggleRoadmapMilestone,
} from "@/lib/career/roadmap-generator";
import { TARGET_ROLE_OPTIONS } from "@/lib/career/roadmap-types";
import { resolveServerSessionUserId } from "@/lib/auth/server-session";
import { isFeatureEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const userId = await resolveServerSessionUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: "Sign in to access your roadmap." }, { status: 401 });

    const isEnabled = await isFeatureEnabled("ai_career_roadmap");
    if (!isEnabled) {
      return NextResponse.json({ success: false, error: "Module disabled by feature flag" }, { status: 403 });
    }

    const roadmap = await getActiveCareerRoadmap(userId);

    return NextResponse.json({
      success: true,
      roadmap,
      targetRoles: TARGET_ROLE_OPTIONS
    });
  } catch (err: any) {
    console.error("[API /api/career/roadmap GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to fetch career roadmap" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await resolveServerSessionUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: "Sign in to access your roadmap." }, { status: 401 });

    const isEnabled = await isFeatureEnabled("ai_career_roadmap");
    if (!isEnabled) {
      return NextResponse.json({ success: false, error: "Module disabled by feature flag" }, { status: 403 });
    }

    const body = await req.json();
    const { targetRole, currentLevel, academicYear } = body;

    if (typeof targetRole !== "string" || !targetRole.trim() || targetRole.length > 100) {
      return NextResponse.json({ success: false, error: "targetRole is required" }, { status: 400 });
    }

    const roadmap = await generateCareerRoadmap({
      userId,
      targetRole,
      currentLevel: typeof currentLevel === "string" ? currentLevel.slice(0, 60) : undefined,
      academicYear: typeof academicYear === "string" ? academicYear.slice(0, 90) : undefined
    });

    return NextResponse.json({
      success: true,
      roadmap
    });
  } catch (err: any) {
    console.error("[API /api/career/roadmap POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to generate roadmap" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const userId = await resolveServerSessionUserId(req);
    if (!userId) return NextResponse.json({ success: false, error: "Sign in to access your roadmap." }, { status: 401 });

    const isEnabled = await isFeatureEnabled("ai_career_roadmap");
    if (!isEnabled) {
      return NextResponse.json({ success: false, error: "Module disabled by feature flag" }, { status: 403 });
    }

    const body = await req.json();
    const { milestoneId, isCompleted } = body;

    if (typeof milestoneId !== "string" || !/^[0-9a-f-]{36}$/i.test(milestoneId) || typeof isCompleted !== "boolean") {
      return NextResponse.json({ success: false, error: "milestoneId is required" }, { status: 400 });
    }

    const ok = await toggleRoadmapMilestone({
      milestoneId,
      isCompleted: Boolean(isCompleted),
      userId
    });

    return NextResponse.json({
      success: ok
    });
  } catch (err: any) {
    console.error("[API /api/career/roadmap PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update milestone" }, { status: 500 });
  }
}
