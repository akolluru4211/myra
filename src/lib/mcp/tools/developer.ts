import { MCPToolDefinition, MCPToolResult } from "../types";
import { queryDb } from "@/lib/db-server";
import { 
  fetchGitHubProfileData, 
  fetchLeetCodeProfileData, 
  verifyLinkedInProfile, 
  synthesizeDeveloperEvidence 
} from "@/lib/services/social-integrations";

export const developerTools: MCPToolDefinition[] = [
  {
    name: "github_get_profile",
    domain: "career",
    description: "Retrieves public GitHub profile, repository summary, top languages, and total stars.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {
      username: { type: "string", description: "GitHub username", required: true }
    },
    handler: async (params): Promise<MCPToolResult> => {
      const res = await fetchGitHubProfileData(params.username);
      if (!res.success) {
        return { success: false, statusCode: 400, error: res.error };
      }
      return { success: true, data: res.data };
    }
  },

  {
    name: "github_list_repositories",
    domain: "career",
    description: "Lists verified public repositories for a GitHub user with language and star metrics.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {
      username: { type: "string", description: "GitHub username", required: true }
    },
    handler: async (params): Promise<MCPToolResult> => {
      const res = await fetchGitHubProfileData(params.username);
      if (!res.success || !res.data) {
        return { success: false, statusCode: 400, error: res.error };
      }
      return { success: true, data: { repositories: res.data.repositories, count: res.data.repositories.length } };
    }
  },

  {
    name: "leetcode_get_problem_stats",
    domain: "career",
    description: "Retrieves verified LeetCode solved problem distribution (Easy, Medium, Hard), rankings, and badges.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {
      username: { type: "string", description: "LeetCode username", required: true }
    },
    handler: async (params): Promise<MCPToolResult> => {
      const res = await fetchLeetCodeProfileData(params.username);
      if (!res.success) {
        return { success: false, statusCode: 400, error: res.error };
      }
      return { success: true, data: res.data };
    }
  },

  {
    name: "linkedin_get_profile",
    domain: "career",
    description: "Validates and returns verified LinkedIn public profile information.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {
      profileUrl: { type: "string", description: "LinkedIn Profile URL", required: true }
    },
    handler: async (params): Promise<MCPToolResult> => {
      const res = verifyLinkedInProfile(params.profileUrl);
      if (!res.success) {
        return { success: false, statusCode: 400, error: res.error };
      }
      return { success: true, data: res.data };
    }
  },

  {
    name: "synthesize_developer_ability_score",
    domain: "career",
    description: "Synthesizes evidence-based Developer Ability Scores from connected GitHub, LeetCode, and LinkedIn data.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {
      userId: { type: "string", description: "Target User ID", required: true },
      githubUsername: { type: "string", description: "GitHub username", required: false },
      leetcodeUsername: { type: "string", description: "LeetCode username", required: false },
      linkedinUrl: { type: "string", description: "LinkedIn Profile URL", required: false }
    },
    handler: async (params): Promise<MCPToolResult> => {
      const [ghRes, lcRes, liRes] = await Promise.all([
        params.githubUsername ? fetchGitHubProfileData(params.githubUsername) : Promise.resolve(null),
        params.leetcodeUsername ? fetchLeetCodeProfileData(params.leetcodeUsername) : Promise.resolve(null),
        params.linkedinUrl ? Promise.resolve(verifyLinkedInProfile(params.linkedinUrl)) : Promise.resolve(null)
      ]);

      const evidenceProfile = synthesizeDeveloperEvidence(
        params.userId,
        ghRes?.success ? ghRes.data : null,
        lcRes?.success ? lcRes.data : null,
        liRes?.success ? liRes.data : null
      );

      return { success: true, data: evidenceProfile };
    }
  },

  {
    name: "sync_connected_profile_to_edworld",
    domain: "career",
    description: "Fetches GitHub, LeetCode, or LinkedIn profile data via MCP and saves it to the user's EdWorld profile and connected_accounts table.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {
      provider: { type: "string", description: "GITHUB, LEETCODE, or LINKEDIN", required: true },
      identifier: { type: "string", description: "Username or profile URL", required: true }
    },
    handler: async (params, context): Promise<MCPToolResult> => {
      const provider = String(params.provider || "").toUpperCase();
      const input = String(params.identifier || "").trim();
      if (!["GITHUB", "LEETCODE", "LINKEDIN"].includes(provider) || !input) {
        return { success: false, statusCode: 400, error: "Valid provider (GITHUB, LEETCODE, LINKEDIN) and identifier required." };
      }

      const result = provider === "GITHUB"
        ? await fetchGitHubProfileData(input)
        : provider === "LEETCODE"
          ? await fetchLeetCodeProfileData(input)
          : verifyLinkedInProfile(input);

      if (!result.success || !result.data) {
        return { success: false, statusCode: 422, error: result.error || "Unable to fetch profile." };
      }

      const data = result.data;
      const url = provider === "GITHUB"
        ? `https://github.com/${encodeURIComponent(data.username || "")}`
        : provider === "LEETCODE"
          ? `https://leetcode.com/u/${encodeURIComponent(data.username || "")}/`
          : `https://www.linkedin.com/in/${encodeURIComponent(data.username || "")}`;

      await queryDb(
        `INSERT INTO public.connected_accounts (
           user_id, provider, provider_username, profile_url, sync_status, synced_data, last_synced_at, updated_at
         )
         VALUES ($1, $2, $3, $4, 'active', $5::jsonb, NOW(), NOW())
         ON CONFLICT (user_id, provider) DO UPDATE SET
           provider_username = EXCLUDED.provider_username,
           profile_url = EXCLUDED.profile_url,
           sync_status = 'active',
           synced_data = EXCLUDED.synced_data,
           last_synced_at = NOW(),
           updated_at = NOW()`,
        [context.userId, provider, data.username, url, JSON.stringify({ [provider.toLowerCase()]: data })]
      );

      const field = provider === "GITHUB" ? "github_url" : provider === "LEETCODE" ? "leetcode_url" : "linkedin_url";
      await queryDb(`UPDATE public.profiles SET ${field} = $1, updated_at = NOW() WHERE id = $2::uuid`, [url, context.userId]);

      return { success: true, data: { provider, url, synced: data } };
    }
  },

  {
    name: "generate_resume_draft_from_integrations",
    domain: "career",
    description: "Synthesizes connected GitHub, LeetCode, and LinkedIn data into a ready-to-use ATS resume draft.",
    requiredRoles: ["CLIENT", "student", "working_professional", "ADMIN", "SUPER_ADMIN"],
    parameters: {},
    handler: async (_params, context): Promise<MCPToolResult> => {
      const { rows: accounts } = await queryDb(
        `SELECT provider, profile_url, synced_data FROM public.connected_accounts WHERE user_id = $1`,
        [context.userId]
      );

      let github: any = null;
      let leetcode: any = null;
      let linkedin: any = null;
      const links: Record<string, string> = {};

      for (const acc of accounts) {
        const p = String(acc.provider || "").toUpperCase();
        if (p === "GITHUB") {
          github = acc.synced_data?.github || null;
          if (acc.profile_url) links.github = acc.profile_url;
        } else if (p === "LEETCODE") {
          leetcode = acc.synced_data?.leetcode || null;
          if (acc.profile_url) links.leetcode = acc.profile_url;
        } else if (p === "LINKEDIN") {
          linkedin = acc.synced_data?.linkedin || null;
          if (acc.profile_url) links.linkedin = acc.profile_url;
        }
      }

      const technicalSkills = Array.from(
        new Set<string>([
          ...(Array.isArray(github?.topLanguages) ? github.topLanguages : []),
          ...(Array.isArray(linkedin?.skills) ? linkedin.skills : []),
          ...(leetcode?.totalSolved ? ["Data Structures & Algorithms", "Problem Solving"] : []),
        ])
      ).slice(0, 14);

      const projects = Array.isArray(github?.repositories)
        ? github.repositories.slice(0, 3).map((r: any) => ({
            id: `gh-${r.id || r.name}`,
            name: r.name,
            description: r.description || `Built with ${r.language || "modern tech"} (${r.stars || 0} stars).`,
            technologies: r.language ? [r.language] : [],
            link: r.htmlUrl || "",
          }))
        : [];

      const summaryParts: string[] = [];
      if (linkedin?.headline) summaryParts.push(linkedin.headline);
      if (github?.publicRepos) summaryParts.push(`${github.publicRepos} public GitHub repositories`);
      if (leetcode?.totalSolved) summaryParts.push(`${leetcode.totalSolved} LeetCode problems solved`);

      return {
        success: true,
        data: {
          connectedCount: accounts.length,
          summary: summaryParts.join(" • "),
          technicalSkills,
          projects,
          experience: Array.isArray(linkedin?.experience) ? linkedin.experience : [],
          links,
        },
      };
    }
  }
];
