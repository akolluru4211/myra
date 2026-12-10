import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireCollabAuth, sanitizeStringArray, sanitizeText } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const sp = req.nextUrl.searchParams;
    const requestedSkills = sanitizeStringArray(sp.get("skills") || "", 10, 40).map((s) => s.toLowerCase());
    const institutionFilter = sanitizeText(sp.get("university") || "", 120).toLowerCase();

    // Fetch real public 18+ student profiles (never expose emails/phones or minors)
    const { rows: profiles } = await queryDb(
      `SELECT id, name, username, headline, avatar_url, institution, career_stage, skills, interests
       FROM public.profiles
       WHERE id <> $1::uuid
         AND COALESCE(is_public, true) = true
         AND COALESCE(age_band, '18+') = '18+'
         AND name IS NOT NULL
       ORDER BY updated_at DESC NULLS LAST
       LIMIT 60`,
      [auth.userId]
    );

    const scored = profiles
      .map((p: any) => {
        const studentSkills = [
          ...(Array.isArray(p.skills) ? p.skills : []),
          ...(Array.isArray(p.interests) ? p.interests.map((i: any) => (typeof i === "string" ? i : i?.name)).filter(Boolean) : []),
        ];
        const lowerSkills = studentSkills.map((s) => String(s).toLowerCase());
        const overlap = requestedSkills.filter((reqSk) => lowerSkills.some((s) => s.includes(reqSk) || reqSk.includes(s)));
        const sameUni =
          institutionFilter && p.institution && String(p.institution).toLowerCase().includes(institutionFilter);
        const matchScore = overlap.length * 25 + (sameUni ? 20 : 0) + (p.headline ? 10 : 0);

        return {
          id: p.id,
          name: p.name,
          username: p.username,
          headline: p.headline || "EdWorld Builder",
          avatarUrl: p.avatar_url || null,
          institution: p.institution || null,
          careerStage: p.career_stage || "PROFESSIONAL",
          skills: Array.from(new Set(studentSkills)).slice(0, 8),
          matchedSkills: overlap,
          matchScore,
        };
      })
      .sort((a: any, b: any) => b.matchScore - a.matchScore)
      .slice(0, 20);

    return NextResponse.json({ success: true, recommendations: scored });
  } catch (err: any) {
    console.error("[EdSquad Recommendations GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load recommendations" }, { status: 500 });
  }
}
