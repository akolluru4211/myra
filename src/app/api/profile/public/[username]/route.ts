import { skillLabels } from "@/lib/skill-labels";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { queryDb } from "@/lib/db-server";
import { validateSession } from "@/lib/otp-service";
import { apiSuccess, apiError } from "@/lib/api-response";

function publishedLink(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { username: string } }
) {
  const usernameParam = (params.username || "").trim();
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

    const { rows } = await queryDb(
      "SELECT * FROM public.profiles WHERE lower(username) = lower($1) OR id::text = lower($1) ORDER BY (id::text = lower($1)) DESC LIMIT 1",
      [usernameParam]
    );
    const profile = rows[0];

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
    const isOwner = currentUser?.id === targetUserId || sessionUserId === targetUserId;

    if (!isOwner && (profile.is_public !== true || profile.age_band !== "18+")) {
      return apiError("RESOURCE_NOT_FOUND", "Public profile not found.", 404, {}, requestId);
    }

    // Include only records the owner published.
    let projects: any[] = [];
    if (targetUserId) {
      try {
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
              githubUrl: fields.github_url !== false ? publishedLink(p.github_url) : null,
              liveUrl: fields.live_url !== false ? publishedLink(p.live_url) : null,
              tags: fields.tech_stack !== false ? skillLabels(p.tech_stack) : [],
              isStudentRecord: true,
              created_at: p.created_at,
            };
          });
          projects = [...projects, ...formattedSr];
        }

        // Also fetch Career Evidence explicitly published to 'portfolio' (respecting profile visibility & 18+ rules)
        {
          const { rows: evProjects } = await queryDb(
            `SELECT id, title, description, evidence_url, demo_url, skills, individual_contribution,
                    is_self_reported, reviewer_feedback, review_checks, created_at
             FROM public.career_evidence
             WHERE user_id = $1::uuid AND visibility = 'portfolio' ORDER BY created_at DESC`,
            [targetUserId]
          );
          if (evProjects && evProjects.length > 0) {
            const formattedEv = evProjects.map((e: any) => ({
              id: e.id,
              title: e.title,
              description: e.description,
              githubUrl: publishedLink(e.evidence_url),
              liveUrl: publishedLink(e.demo_url),
              tags: skillLabels(e.skills),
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
      } catch { throw new Error("Published items unavailable"); }
    }

    // Include only published certificates.
    let certs: any[] = [];
    if (targetUserId) {
      try {
        // Published certificates only. from student_certificates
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
            verificationUrl: publishedLink(c.verification_url),
            isVerified: c.is_verified,
            isStudentRecord: true,
            created_at: c.created_at,
          }));
          certs = [...certs, ...formattedCerts];
        }
      } catch { throw new Error("Published items unavailable"); }
    }

    const sanitizedProfile = {
      id: targetUserId,
      userId: targetUserId,
      name: profile.name || profile.display_name || usernameParam,
      username: profile.username || usernameParam,
      headline: profile.headline || "",
      bio: profile.bio || "",
      avatarUrl: profile.avatar_url || null,
      skills: skillLabels(Array.isArray(profile.skills) ? profile.skills : profile.interests),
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
      portfolioUrl: profile.portfolio_url || null,
      isPublic: profile.is_public === true && profile.age_band === "18+",
      isMentor: Boolean(profile.is_mentor),
      mentorTags: profile.mentor_tags || [],
      ageBand: profile.age_band || null,
      isOwner: Boolean(isOwner),
      projects,
      certifications: certs
    };

    const response = apiSuccess(sanitizedProfile, 200, requestId);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error: any) {
    console.error("[Public Profile API Error]:", error);
    return apiError(
      "INTERNAL_SERVER_ERROR",
      "Failed to load public profile data.",
      500,
      undefined,
      requestId
    );
  }
}
