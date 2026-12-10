import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const [resumesRes, templatesRes] = await Promise.all([
      queryDb(
        `SELECT id, title, target_role, template_id, is_primary, last_ats_score, source_file_name, export_count, content, created_at, updated_at
         FROM public.resumes
         WHERE user_id = $1::uuid
         ORDER BY updated_at DESC`,
        [auth.userId]
      ),
      queryDb(`SELECT id, name, category, description FROM public.resume_templates ORDER BY name ASC`),
    ]);

    return NextResponse.json({
      success: true,
      resumes: resumesRes.rows,
      templates: templatesRes.rows,
    });
  } catch (err) {
    console.error("[Resume List Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load resumes" }, { status: 500 });
  }
}
