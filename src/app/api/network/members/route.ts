import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { PublicUserProfile } from "@/lib/types";
import { formatEdId } from "@/lib/utils";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await resolveAuthenticatedUser(req);
    const currentUserId = authUser?.userId || null;
    if (!currentUserId) {
      return NextResponse.json({ error: "Sign in to view the member directory." }, { status: 401 });
    }
    const networkType = (req.nextUrl.searchParams.get("type") || "all").toLowerCase();
    const searchQuery = (req.nextUrl.searchParams.get("query") || "").trim().toLowerCase();
    const limit = Math.min(parseInt(req.nextUrl.searchParams.get("limit") || "50", 10), 100);
    const offset = Math.max(parseInt(req.nextUrl.searchParams.get("offset") || "0", 10), 0);

    const pool = getDbPool();

    // 1. Fetch active blocks involving current user (both blocked by and blocker)
    const blockedUserIds: string[] = [];
    if (currentUserId) {
      try {
        const blocksRes = await pool.query(
          `SELECT blocker_id, blocked_id FROM public.user_blocks WHERE blocker_id = $1 OR blocked_id = $1`,
          [currentUserId]
        );
        blocksRes.rows.forEach((b: any) => {
          blockedUserIds.push(b.blocker_id === currentUserId ? b.blocked_id : b.blocker_id);
        });
      } catch (blockErr) {
        throw blockErr;
      }
    }

    // List public adult profiles across all tracks.
    const membersRes = await pool.query(`
      SELECT 
        p.id,
        p.name,
        to_jsonb(p)->>'avatar_url' AS avatar_url,
        CASE WHEN (to_jsonb(p)->>'show_college')::boolean IS DISTINCT FROM false THEN COALESCE(to_jsonb(p)->>'college', to_jsonb(p)->>'institution') END AS college,
        CASE WHEN (to_jsonb(p)->>'show_college')::boolean IS DISTINCT FROM false THEN to_jsonb(p)->>'degree' END AS degree,
        CASE WHEN (to_jsonb(p)->>'show_experience')::boolean IS DISTINCT FROM false THEN COALESCE(to_jsonb(p)->>'company', to_jsonb(p)->>'current_company') END AS company,
        p.username,
        p.age_band,
        p.headline,
        p.bio,
        p.grade_level,
        p.career_stage,
        CASE WHEN (to_jsonb(p)->>'show_skills')::boolean IS DISTINCT FROM false THEN p.interests END AS interests,
        p.is_mentor,
        p.mentor_tags,
        p.is_public,
        p.visual_mode,
        p.created_at,
        u.grade,
        u.is_admin,
        u.is_employer
      FROM public.profiles p
      LEFT JOIN public.users u ON u.id = p.id
      WHERE p.is_public = true
        AND (p.career_stage IS NULL OR LOWER(p.career_stage) != 'junior')
        AND COALESCE(p.age_band::text, to_jsonb(u)->>'age_band') = '18+'
        AND (to_jsonb(p)->>'show_in_network')::boolean IS DISTINCT FROM false
        AND UPPER(COALESCE(to_jsonb(p)->>'visibility', 'PUBLIC')) = 'PUBLIC'
      ORDER BY p.created_at DESC
    `);

    const rawProfiles = membersRes.rows || [];

    // Filter out current user and blocked users
    const validProfiles = rawProfiles.filter((p: any) => {
      if (blockedUserIds.includes(p.id)) return false;
      return true;
    });

    // 3. Fetch connections involving current user using recipient_id
    const connectionMap = new Map<string, { id: string; status: string; isRequester: boolean }>();
    const currentUserAcceptedConnectionSet = new Set<string>();

    if (currentUserId) {
      try {
        const userConnsRes = await pool.query(
          `SELECT id, requester_id, recipient_id, status FROM public.connections WHERE requester_id = $1 OR recipient_id = $1`,
          [currentUserId]
        );

        userConnsRes.rows.forEach((c: any) => {
          const isReq = c.requester_id === currentUserId;
          const targetId = isReq ? c.recipient_id : c.requester_id;
          const normStatus = (c.status || "").toUpperCase();

          connectionMap.set(targetId, {
            id: c.id,
            status: normStatus,
            isRequester: isReq,
          });

          if (normStatus === "ACCEPTED") {
            currentUserAcceptedConnectionSet.add(targetId);
          }
        });
      } catch (connErr) {
        console.warn("[User Connections Query Note]:", connErr);
      }
    }

    // 4. Fetch all accepted connections for calculating mutual connections
    const userToAcceptedSet = new Map<string, Set<string>>();
    try {
      const allAcceptedConns = await pool.query(
        `SELECT requester_id, recipient_id FROM public.connections WHERE UPPER(status) = 'ACCEPTED'`
      );

      allAcceptedConns.rows.forEach((c: any) => {
        if (!userToAcceptedSet.has(c.requester_id)) userToAcceptedSet.set(c.requester_id, new Set());
        if (!userToAcceptedSet.has(c.recipient_id)) userToAcceptedSet.set(c.recipient_id, new Set());
        userToAcceptedSet.get(c.requester_id)!.add(c.recipient_id);
        userToAcceptedSet.get(c.recipient_id)!.add(c.requester_id);
      });
    } catch (allConnsErr) {
      console.warn("[All Accepted Connections Note]:", allConnsErr);
    }

    // 5. Map and classify profiles into PublicUserProfile objects (strictly authentic data)
    const mappedMembers: PublicUserProfile[] = validProfiles.map((p: any) => {
      const pId = p.id;
      const rawStage = (p.career_stage || "").toLowerCase();
      const rawGrade = (p.grade_level || p.grade || "").toLowerCase();

      const isStudent =
        rawStage === "college" ||
        rawStage === "student" ||
        rawGrade.includes("college") ||
        rawGrade.includes("year") ||
        rawGrade.includes("class") ||
        rawStage !== "working_professional";

      const userType: "STUDENT" | "WORKING_PROFESSIONAL" = isStudent ? "STUDENT" : "WORKING_PROFESSIONAL";

      // Parse skills safely from interests JSON array (zero fabricated fallbacks)
      let parsedSkills: string[] = [];
      if (Array.isArray(p.interests)) {
        parsedSkills = p.interests.map((i: any) => (typeof i === "string" ? i : i?.name)).filter((skill: unknown) => typeof skill === "string" && Boolean(skill.trim()));
      }

      // Compute mutual connections with current user
      let mutualCount = 0;
      if (currentUserId && currentUserAcceptedConnectionSet.size > 0 && userToAcceptedSet.has(pId)) {
        const targetConns = userToAcceptedSet.get(pId)!;
        currentUserAcceptedConnectionSet.forEach((friendId) => {
          if (friendId !== pId && targetConns.has(friendId)) {
            mutualCount++;
          }
        });
      }

      // Resolve connection status
      let connectionStatus: "none" | "pending_sent" | "pending_received" | "accepted" | "declined" | "blocked" = "none";
      let connectionId: string | undefined;

      if (connectionMap.has(pId)) {
        const conn = connectionMap.get(pId)!;
        connectionId = conn.id;
        if (conn.status === "ACCEPTED") connectionStatus = "accepted";
        else if (conn.status === "PENDING") connectionStatus = conn.isRequester ? "pending_sent" : "pending_received";
        else if (conn.status === "DECLINED") connectionStatus = "declined";
        else if (conn.status === "BLOCKED") connectionStatus = "blocked";
      }

      const displayName = p.name || p.username || "Member";
      const displayUsername = p.username || p.id;

      return {
        userId: p.id,
        edId: formatEdId(p.id),
        username: displayUsername,
        name: displayName,
        avatarUrl: p.avatar_url || undefined,
        headline: p.headline || (isStudent ? "Student" : "Technology Professional"),
        bio: p.bio || undefined,
        role: userType,
        userType,
        college: p.college || undefined,
        degree: p.degree || undefined,
        currentRole: p.headline || undefined,
        company: p.company || undefined,
        skills: parsedSkills,
        timetable: [],
        isPublic: true,
        visibility: "PUBLIC",
        showInNetwork: true,
        isMentor: Boolean(p.is_mentor),
        mentorTags: p.mentor_tags || [],
        ageBand: p.age_band || "18+",
        mutualConnectionsCount: mutualCount,
        connectionStatus,
        connectionId,
      };
    });

    // 6. Apply search query across real database fields
    let filtered = mappedMembers;
    if (searchQuery) {
      filtered = mappedMembers.filter((m) => {
        const matchName = m.name.toLowerCase().includes(searchQuery);
        const matchUsername = m.username.toLowerCase().includes(searchQuery);
        const matchEdId = (m.edId || "").toLowerCase().includes(searchQuery);
        const matchHeadline = (m.headline || "").toLowerCase().includes(searchQuery);
        const matchBio = (m.bio || "").toLowerCase().includes(searchQuery);
        const matchSkills = (m.skills || []).some((s) => s.toLowerCase().includes(searchQuery));
        return matchName || matchUsername || matchEdId || matchHeadline || matchBio || matchSkills;
      });
    }

    // 7. Separate into students and professionals
    const students = filtered.filter((m) => m.userType === "STUDENT");
    const professionals = filtered.filter((m) => m.userType === "WORKING_PROFESSIONAL");

    let resultMembers = filtered;
    if (networkType === "student" || networkType === "students") {
      resultMembers = students;
    } else if (networkType === "professional" || networkType === "professionals" || networkType === "working_professional") {
      resultMembers = professionals;
    }

    const paginated = resultMembers.slice(offset, offset + limit);

    return NextResponse.json({
      success: true,
      students: students.slice(0, 50),
      professionals: professionals.slice(0, 50),
      members: paginated,
      total: resultMembers.length,
      counts: {
        total: mappedMembers.length,
        students: students.length,
        professionals: professionals.length,
      },
    });
  } catch (err: any) {
    console.error("[Network Members Exception]:", err);
    return NextResponse.json({ success: false, error: "Member directory unavailable." }, { status: 500 });
  }
}
