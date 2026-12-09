import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { queryDb } from "@/lib/db-server";
import { validateSession } from "@/lib/otp-service";
import { apiSuccess, apiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { username: string } }
) {
  const usernameParam = decodeURIComponent(params.username || "").trim();
  const requestId = req.headers.get("x-request-id") || undefined;

  if (!usernameParam) {
    return apiError("VALIDATION_ERROR", "Username parameter is required.", 400, undefined, requestId);
  }

  try {
    const supabase = createClient();

    // 1. Identify current authenticated viewer
    const { data: { user: currentUser } } = await supabase.auth.getUser();

    const sessionToken =
      req.cookies.get("edworld_session")?.value ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      req.headers.get("x-session-token");

    let sessionUserId: string | null = null;
    if (sessionToken) {
      try {
        const sessionResult = validateSession(sessionToken);
        if (sessionResult?.valid && sessionResult.userId) {
          sessionUserId = sessionResult.userId;
        }
      } catch (err) {
        // Ignore session decode errors
      }
    }

    let profile: any = null;

    // 2. Primary lookup: Call SECURITY DEFINER RPC to bypass RLS and match username, name, or id
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc("get_public_profile", {
        p_identifier: usernameParam,
      });

      if (!rpcError && rpcData && rpcData.found) {
        profile = rpcData;
      }
    } catch (rpcErr) {
      console.warn("[Public Profile RPC Notice]:", rpcErr);
    }

    // 3. Resilient Fallbacks via Postgres queryDb (avoids UUID cast errors and anon RLS blocks)
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(usernameParam);
    if (!profile) {
      const { rows: directRows } = await queryDb(
        isUuid
          ? `SELECT * FROM public.profiles WHERE id = $1::uuid LIMIT 1`
          : `SELECT * FROM public.profiles
             WHERE LOWER(username) = LOWER($1)
                OR LOWER(name) = LOWER($1)
                OR LOWER(display_name) = LOWER($1)
                OR LOWER(SPLIT_PART(COALESCE(email, ''), '@', 1)) = LOWER($1)
             LIMIT 1`,
        [usernameParam]
      );
      if (directRows[0]) {
        profile = directRows[0];
      }
    }

    // Fallback: Check users table safely (only cast id to uuid when valid UUID)
    if (!profile) {
      const { rows: userRows } = await queryDb(
        isUuid
          ? `SELECT * FROM public.users WHERE id = $1::uuid LIMIT 1`
          : `SELECT * FROM public.users
             WHERE LOWER(SPLIT_PART(COALESCE(email, ''), '@', 1)) = LOWER($1)
                OR LOWER(name) = LOWER($1)
                OR LOWER(REPLACE(COALESCE(name, ''), ' ', '_')) = LOWER($1)
             LIMIT 1`,
        [usernameParam]
      );
      const userRecord = userRows[0];

      if (userRecord) {
        profile = {
          id: userRecord.id,
          user_id: userRecord.id,
          name: userRecord.name || "Software Engineer",
          email: userRecord.email,
          username: usernameParam,
          career_stage: userRecord.career_stage || "PROFESSIONAL",
          headline: "Software Engineer & Builder",
          is_public: true,
          age_band: userRecord.age_band || "18+",
          created_at: userRecord.created_at || new Date().toISOString()
        };
      }
    }

    // Fallback: Match by name prefix if handle has a suffix (e.g. adarsh from adarsh_2026)
    if (!profile && (usernameParam.includes("_") || usernameParam.includes("-"))) {
      const namePrefix = usernameParam.split(/[_-]/)[0];
      if (namePrefix.length >= 3) {
        const { data: prefixProfile } = await supabase
          .from("profiles")
          .select("*")
          .or(`name.ilike.${namePrefix} %,email.ilike.${namePrefix}%`)
          .limit(1)
          .maybeSingle();

        if (prefixProfile) {
          profile = prefixProfile;
          if (!prefixProfile.username) {
            profile.username = usernameParam;
            Promise.resolve(
              supabase.from("profiles").update({ username: usernameParam }).eq("id", prefixProfile.id)
            ).catch(() => {});
          }
        }
      }
    }

    // If still no profile found
    if (!profile) {
      return apiError(
        "RESOURCE_NOT_FOUND",
        `User profile for "${usernameParam}" was not found.`,
        404,
        { username: usernameParam },
        requestId
      );
    }

    const targetUserId = profile.id || profile.user_id;
    const isOwner = Boolean(
      (currentUser && (currentUser.id === targetUserId || currentUser.email === profile.email)) ||
      (sessionUserId && (sessionUserId === targetUserId || sessionUserId === profile.id || sessionUserId === profile.user_id))
    );

    if (!isOwner && (profile.is_public !== true || profile.age_band !== "18+")) {
      return apiError("RESOURCE_NOT_FOUND", "Public profile not found.", 404, {}, requestId);
    }

    // 5. Fetch verified public projects & student record published projects
    let projects: any[] = [];
    if (targetUserId) {
      try {
        const { data: pData } = await supabase
          .from("projects")
          .select("*")
          .eq("user_id", targetUserId)
          .order("created_at", { ascending: false });
        if (pData) projects = pData;

        // Also fetch published projects from student_projects
        const { data: srProjects } = await supabase
          .from("student_projects")
          .select("id, title, description, github_url, live_url, tech_stack, is_published, published_fields, created_at")
          .eq("user_id", targetUserId)
          .eq("is_published", true)
          .order("created_at", { ascending: false });

        if (srProjects && srProjects.length > 0) {
          const formattedSr = srProjects.map((p) => {
            const fields = p.published_fields || {};
            return {
              id: p.id,
              title: p.title,
              description: fields.description !== false ? p.description : "",
              githubUrl: fields.github_url !== false ? p.github_url : null,
              liveUrl: fields.live_url !== false ? p.live_url : null,
              tags: fields.tech_stack !== false ? (p.tech_stack || []) : [],
              isStudentRecord: true,
              created_at: p.created_at,
            };
          });
          projects = [...projects, ...formattedSr];
        }

        // Also fetch Career Evidence explicitly published to 'portfolio' (respecting profile visibility & 18+ rules)
        const allowPortfolioEvidence =
          (profile.is_public !== false && (profile.age_band || "18+") === "18+") || isOwner;
        if (allowPortfolioEvidence) {
          const { data: evProjects } = await supabase
            .from("career_evidence")
            .select("id, title, description, evidence_url, demo_url, skills, individual_contribution, is_self_reported, reviewer_feedback, review_checks, created_at")
            .eq("user_id", targetUserId)
            .eq("visibility", "portfolio")
            .order("created_at", { ascending: false });

          if (evProjects && evProjects.length > 0) {
            const formattedEv = evProjects.map((e: any) => ({
              id: e.id,
              title: e.title,
              description: e.description,
              githubUrl: e.evidence_url || null,
              liveUrl: e.demo_url || null,
              tags: e.skills || [],
              individualContribution: e.individual_contribution || null,
              isSelfReported: e.is_self_reported !== false,
              reviewerFeedback: e.reviewer_feedback || null,
              reviewChecks: e.review_checks || null,
              isPortfolioEvidence: true,
              created_at: e.created_at,
            }));
            projects = [...projects, ...formattedEv];
          }
        }
      } catch (_) {}
    }

    // 6. Fetch verified certifications & student record published certificates
    let certs: any[] = [];
    if (targetUserId) {
      try {
        const { data: cData } = await supabase
          .from("certifications")
          .select("*")
          .eq("user_id", targetUserId)
          .order("created_at", { ascending: false });
        if (cData) certs = cData;

        // Also fetch published certificates from student_certificates
        const { data: srCerts } = await supabase
          .from("student_certificates")
          .select("id, title, issuer, issue_date, credential_id, verification_url, is_verified, is_published, created_at")
          .eq("user_id", targetUserId)
          .eq("is_published", true)
          .order("created_at", { ascending: false });

        if (srCerts && srCerts.length > 0) {
          const formattedCerts = srCerts.map((c) => ({
            id: c.id,
            title: c.title,
            issuer: c.issuer,
            issueDate: c.issue_date,
            credentialId: c.credential_id,
            verificationUrl: c.verification_url,
            isVerified: c.is_verified,
            isStudentRecord: true,
            created_at: c.created_at,
          }));
          certs = [...certs, ...formattedCerts];
        }
      } catch (_) {}
    }

    // 7. Enrich from Postgres profiles so avatar_url and institution are always authoritative
    if (targetUserId) {
      try {
        const { rows: extraRows } = await queryDb(
          `SELECT avatar_url, institution, headline, username FROM public.profiles WHERE id = $1::uuid LIMIT 1`,
          [targetUserId]
        );
        if (extraRows[0]) {
          profile.avatar_url = extraRows[0].avatar_url || profile.avatar_url || null;
          profile.institution = extraRows[0].institution || profile.institution || null;
          profile.college = extraRows[0].institution || profile.college || null;
          profile.headline = extraRows[0].headline || profile.headline || null;
          profile.username = extraRows[0].username || profile.username || null;
        }
      } catch {}
    }

    const sanitizedProfile = {
      id: targetUserId,
      userId: targetUserId,
      name: profile.name || profile.display_name || "Software Engineer",
      username: profile.username || usernameParam,
      headline: profile.headline || "Full Stack Software Engineer & Platform Builder",
      bio: profile.bio || "",
      avatarUrl: profile.avatar_url || null,
      skills: Array.isArray(profile.skills) ? profile.skills : Array.isArray(profile.interests) ? profile.interests : [],
      role: profile.role || profile.career_stage || "MEMBER",
      careerStage: profile.career_stage || "PROFESSIONAL",
      college: profile.college || profile.institution || profile.grade_level || null,
      degree: profile.degree || null,
      branch: profile.branch || profile.field_of_study || null,
      graduationYear: profile.graduation_year || null,
      company: profile.company || profile.current_company || null,
      jobTitle: profile.job_title || profile.target_role || null,
      location: profile.location || null,
      githubUrl: profile.github_url || null,
      linkedinUrl: profile.linkedin_url || null,
      leetcodeUrl: profile.leetcode_url || null,
      portfolioUrl: profile.portfolio_url || `https://edworld.co.in/${profile.username || usernameParam}`,
      isPublic: true,
      isMentor: Boolean(profile.is_mentor),
      mentorTags: profile.mentor_tags || [],
      ageBand: profile.age_band || "18+",
      isOwner: Boolean(isOwner),
      projects: projects.length > 0 ? projects : (profile.projects || []),
      certifications: certs.length > 0 ? certs : (profile.certifications || [])
    };

    return apiSuccess(sanitizedProfile, 200, requestId);
  } catch (error: any) {
    console.error("[Public Profile API Error]:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      error?.message || "Failed to load public profile data.",
      500,
      undefined,
      requestId
    );
  }
}
