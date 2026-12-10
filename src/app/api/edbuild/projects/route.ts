import { NextRequest, NextResponse } from "next/server";
import { getDbPool, queryDb } from "@/lib/db-server";
import {
  isValidUuid,
  logCollabActivity,
  PROJECT_CATEGORIES,
  PROJECT_STAGES,
  requireCollabAuth,
  sanitizeHttpsUrl,
  sanitizeStringArray,
  sanitizeText,
} from "@/lib/collab/collab-server";
import { getClientIp, rateLimit } from "@/lib/rate-limiter";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const sp = req.nextUrl.searchParams;
    const scope = sp.get("scope") || "discover"; // discover | my | saved
    const search = sanitizeText(sp.get("search") || "", 120).toLowerCase();
    const category = sanitizeText(sp.get("category") || "", 60);
    const stage = sanitizeText(sp.get("stage") || "", 60);
    const skill = sanitizeText(sp.get("skill") || "", 60).toLowerCase();
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(sp.get("limit") || "18", 10) || 18));
    const offset = (page - 1) * limit;

    const params: any[] = [auth.userId];
    const where: string[] = [];

    if (scope === "my") {
      where.push(
        `(p.owner_id = $1::uuid OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = p.id AND pm.user_id = $1::uuid))`
      );
    } else if (scope === "saved") {
      where.push(
        `EXISTS (SELECT 1 FROM public.saved_projects sp WHERE sp.project_id = p.id AND sp.user_id = $1::uuid)`
      );
      where.push(
        `(p.visibility = 'public' OR p.owner_id = $1::uuid OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = p.id AND pm.user_id = $1::uuid))`
      );
    } else {
      where.push(`p.visibility = 'public'`);
    }

    if (category && category !== "All") {
      params.push(category);
      where.push(`p.category = $${params.length}`);
    }
    if (stage && stage !== "All") {
      params.push(stage);
      where.push(`p.stage = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(
        `(LOWER(p.name) LIKE $${params.length} OR LOWER(p.short_description) LIKE $${params.length} OR LOWER(p.problem_statement) LIKE $${params.length})`
      );
    }
    if (skill) {
      params.push(skill);
      where.push(
        `EXISTS (SELECT 1 FROM unnest(p.required_skills || p.tech_stack) AS s WHERE LOWER(s) = $${params.length})`
      );
    }

    params.push(limit, offset);
    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const { rows } = await queryDb(
      `SELECT p.*,
              prof.name AS owner_name,
              prof.username AS owner_username,
              prof.avatar_url AS owner_avatar,
              (SELECT count(*)::int FROM public.project_members pm WHERE pm.project_id = p.id) AS member_count,
              EXISTS (SELECT 1 FROM public.saved_projects sp WHERE sp.project_id = p.id AND sp.user_id = $1::uuid) AS is_saved,
              EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = p.id AND pm.user_id = $1::uuid) AS is_member
       FROM public.edbuild_projects p
       LEFT JOIN public.profiles prof ON prof.id = p.owner_id
       ${whereClause}
       ORDER BY p.updated_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return NextResponse.json({
      success: true,
      projects: rows,
      page,
      limit,
    });
  } catch (err: any) {
    console.error("[EdBuild Projects GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load projects" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const rl = rateLimit(`edbuild-create:${auth.userId}:${getClientIp(req)}`, { limit: 15, windowMs: 60_000 });
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: "Too many project requests. Please wait." }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const name = sanitizeText(body.name, 140);
    const shortDescription = sanitizeText(body.shortDescription ?? body.short_description, 500);
    if (name.length < 3 || shortDescription.length < 10) {
      return NextResponse.json(
        { success: false, error: "Project name (3+ chars) and short description (10+ chars) are required." },
        { status: 400 }
      );
    }

    const problemStatement = sanitizeText(body.problemStatement ?? body.problem_statement, 3000);
    const proposedSolution = sanitizeText(body.proposedSolution ?? body.proposed_solution, 3000);
    const rawCategory = sanitizeText(body.category, 60);
    const category = PROJECT_CATEGORIES.includes(rawCategory as any) ? rawCategory : "Software";
    const rawStage = sanitizeText(body.stage, 40);
    const stage = PROJECT_STAGES.includes(rawStage as any) ? rawStage : "Idea";
    const requiredSkills = sanitizeStringArray(body.requiredSkills ?? body.required_skills, 20, 50);
    const techStack = sanitizeStringArray(body.techStack ?? body.tech_stack, 20, 50);
    const teamSize = Math.min(50, Math.max(1, parseInt(String(body.teamSize ?? body.team_size ?? 4), 10) || 4));
    const visibility = body.visibility === "private" ? "private" : "public";
    const githubUrl = sanitizeHttpsUrl(body.githubUrl ?? body.github_url);
    const demoUrl = sanitizeHttpsUrl(body.demoUrl ?? body.demo_url);
    const deadlineRaw = body.deadline ? new Date(body.deadline) : null;
    const deadline = deadlineRaw && !Number.isNaN(deadlineRaw.getTime()) ? deadlineRaw.toISOString() : null;
    const squadId = isValidUuid(body.squadId ?? body.squad_id) ? (body.squadId ?? body.squad_id) : null;

    const pool = getDbPool();
    const client = await pool.connect();
    let project: any = null;

    try {
      await client.query("BEGIN");
      const insertRes = await client.query(
        `INSERT INTO public.edbuild_projects (
           owner_id, squad_id, name, short_description, problem_statement, proposed_solution,
           category, required_skills, tech_stack, stage, team_size, visibility,
           github_url, demo_url, deadline
         )
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::text[], $9::text[], $10, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          auth.userId,
          squadId,
          name,
          shortDescription,
          problemStatement,
          proposedSolution,
          category,
          requiredSkills,
          techStack,
          stage,
          teamSize,
          visibility,
          githubUrl,
          demoUrl,
          deadline,
        ]
      );
      project = insertRes.rows[0];

      await client.query(
        `INSERT INTO public.project_members (project_id, user_id, role, contribution_summary)
         VALUES ($1::uuid, $2::uuid, 'owner', 'Project Creator & Lead')
         ON CONFLICT (project_id, user_id) DO NOTHING`,
        [project.id, auth.userId]
      );

      // If linked to a squad owned/administered by this user, sync squad members into project_members
      if (squadId) {
        const sqCheck = await client.query(
          `SELECT 1 FROM public.squad_members WHERE squad_id = $1::uuid AND user_id = $2::uuid AND role IN ('owner', 'admin') LIMIT 1`,
          [squadId, auth.userId]
        );
        if (sqCheck.rows.length > 0) {
          await client.query(
            `INSERT INTO public.project_members (project_id, user_id, role)
             SELECT $1::uuid, user_id, CASE WHEN role = 'owner' THEN 'owner' ELSE 'member' END
             FROM public.squad_members
             WHERE squad_id = $2::uuid
             ON CONFLICT (project_id, user_id) DO NOTHING`,
            [project.id, squadId]
          );
        }
      }

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    await logCollabActivity("project", project.id, auth.userId, "project.created", { name, category, stage });

    return NextResponse.json({ success: true, project }, { status: 201 });
  } catch (err: any) {
    console.error("[EdBuild Projects POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create project" }, { status: 500 });
  }
}
