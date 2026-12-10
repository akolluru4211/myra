import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireStudioAuth, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const repoUrl = sanitizeText(body.repoUrl || "", 300);
    const match = repoUrl.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
    if (!match) {
      return NextResponse.json({ success: false, error: "Valid GitHub repository URL is required (e.g. https://github.com/owner/repo)" }, { status: 400 });
    }
    const owner = match[1];
    const repo = match[2].replace(/\.git$/i, "");

    const headers: Record<string, string> = {
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "EdWorld-Project-Studio",
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers,
      signal: AbortSignal.timeout(12000),
    });

    if (repoRes.status === 404) {
      return NextResponse.json({ success: false, error: "Repository not found or is private (connect GitHub OAuth / token)." }, { status: 404 });
    }
    if (repoRes.status === 403 || repoRes.status === 429) {
      return NextResponse.json({ success: false, error: "GitHub API rate limit exceeded. Configure GITHUB_TOKEN or try later." }, { status: 429 });
    }
    if (!repoRes.ok) {
      return NextResponse.json({ success: false, error: `GitHub API returned HTTP ${repoRes.status}` }, { status: 502 });
    }

    const repoData = await repoRes.json();
    if (repoData.private && !token) {
      return NextResponse.json({ success: false, error: "Private repositories require explicit authorization." }, { status: 403 });
    }

    const [langRes, readmeRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${repo}/languages`, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null),
      fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null),
    ]);

    const languages = langRes && langRes.ok ? Object.keys(await langRes.json()) : repoData.language ? [repoData.language] : [];
    let readmeText = "";
    if (readmeRes && readmeRes.ok) {
      const rJson = await readmeRes.json();
      if (rJson.content) {
        readmeText = Buffer.from(rJson.content, "base64").toString("utf8").slice(0, 12000);
      }
    }

    const metadata = {
      fullName: repoData.full_name,
      stars: repoData.stargazers_count ?? 0,
      forks: repoData.forks_count ?? 0,
      visibility: repoData.private ? "private" : "public",
      updatedAt: repoData.updated_at,
      license: repoData.license?.spdx_id || null,
      languages,
    };

    if (body.createDocument !== false) {
      const { rows } = await queryDb(
        `INSERT INTO public.project_documents
         (user_id, title, project_type, problem_statement, tech_stack, github_url, github_metadata, readme_markdown)
         VALUES ($1::uuid, $2, 'Open Source', $3, $4::jsonb, $5, $6::jsonb, $7)
         RETURNING *`,
        [
          auth.userId,
          repoData.name || repo,
          sanitizeText(repoData.description || "", 3000),
          JSON.stringify(languages),
          repoData.html_url || `https://github.com/${owner}/${repo}`,
          JSON.stringify(metadata),
          readmeText,
        ]
      );
      return NextResponse.json({ success: true, project: rows[0], metadata }, { status: 201 });
    }

    return NextResponse.json({ success: true, metadata, readmeMarkdown: readmeText });
  } catch (err) {
    console.error("[Project Studio GitHub Import Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to import GitHub repository" }, { status: 500 });
  }
}
