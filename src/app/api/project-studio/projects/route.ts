import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireStudioAuth, sanitizeHttpsUrl, sanitizeStringArray, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "my"; // 'my' | 'published'

    const sql =
      scope === "published"
        ? `SELECT pd.*, prof.name AS author_name, prof.username AS author_username
           FROM public.project_documents pd
           LEFT JOIN public.profiles prof ON prof.id = pd.user_id
           WHERE pd.is_published = true
           ORDER BY pd.published_at DESC NULLS LAST, pd.updated_at DESC
           LIMIT 30`
        : `SELECT * FROM public.project_documents WHERE user_id = $1::uuid ORDER BY updated_at DESC LIMIT 50`;

    const { rows } = scope === "published" ? await queryDb(sql) : await queryDb(sql, [auth.userId]);
    return NextResponse.json({ success: true, projects: rows });
  } catch (err) {
    console.error("[Project Studio List Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load projects" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const title = sanitizeText(body.title || "", 160);
    if (title.length < 2) {
      return NextResponse.json({ success: false, error: "Project title is required" }, { status: 400 });
    }

    const { rows } = await queryDb(
      `INSERT INTO public.project_documents
       (user_id, title, project_type, problem_statement, objectives, proposed_solution, tech_stack, architecture_notes, implementation_details, features, challenges, results, future_improvements, github_url, demo_url, individual_contribution)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb, $11, $12, $13, $14, $15, $16)
       RETURNING *`,
      [
        auth.userId,
        title,
        sanitizeText(body.projectType || "Personal", 60),
        sanitizeText(body.problemStatement || "", 4000),
        sanitizeText(body.objectives || "", 3000),
        sanitizeText(body.proposedSolution || "", 4000),
        JSON.stringify(sanitizeStringArray(body.techStack, 25)),
        sanitizeText(body.architectureNotes || "", 4000),
        sanitizeText(body.implementationDetails || "", 5000),
        JSON.stringify(sanitizeStringArray(body.features, 25)),
        sanitizeText(body.challenges || "", 3000),
        sanitizeText(body.results || "", 3000),
        sanitizeText(body.futureImprovements || "", 3000),
        sanitizeHttpsUrl(body.githubUrl),
        sanitizeHttpsUrl(body.demoUrl),
        sanitizeText(body.individualContribution || "", 2000),
      ]
    );

    return NextResponse.json({ success: true, project: rows[0] }, { status: 201 });
  } catch (err) {
    console.error("[Project Studio Create Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create project document" }, { status: 500 });
  }
}
