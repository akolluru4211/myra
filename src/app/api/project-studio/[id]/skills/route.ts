import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth, sanitizeHttpsUrl, sanitizeText } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid project ID" }, { status: 400 });

    const { rows: pRows } = await queryDb<{ user_id: string }>(
      `SELECT user_id FROM public.project_documents WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    if (!pRows[0]) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    if (pRows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));

    if (body.kind === "evidence") {
      const title = sanitizeText(body.title || "", 160);
      const evidenceType = sanitizeText(body.evidenceType || "demo_link", 40);
      if (!title) return NextResponse.json({ success: false, error: "Evidence title is required" }, { status: 400 });
      const { rows } = await queryDb(
        `INSERT INTO public.project_evidence (project_document_id, user_id, evidence_type, title, url, summary, verification_level)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, 'evidence_supported')
         RETURNING *`,
        [
          params.id,
          auth.userId,
          evidenceType,
          title,
          sanitizeHttpsUrl(body.url),
          sanitizeText(body.summary || "", 1000),
        ]
      );
      return NextResponse.json({ success: true, evidence: rows[0] }, { status: 201 });
    }

    const skillName = sanitizeText(body.skillName || "", 80);
    if (!skillName) return NextResponse.json({ success: false, error: "skillName is required" }, { status: 400 });
    const evidenceIds = Array.isArray(body.evidenceIds) ? body.evidenceIds.filter(isValidUuid) : [];
    const verificationLevel = evidenceIds.length > 0 ? "evidence_supported" : "self_reported";

    const { rows } = await queryDb(
      `INSERT INTO public.project_skill_mappings (project_document_id, user_id, skill_name, verification_level, evidence_ids, notes)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5::jsonb, $6)
       RETURNING *`,
      [
        params.id,
        auth.userId,
        skillName,
        verificationLevel,
        JSON.stringify(evidenceIds),
        sanitizeText(body.notes || "", 500),
      ]
    );

    return NextResponse.json({ success: true, skillMapping: rows[0] }, { status: 201 });
  } catch (err) {
    console.error("[Project Studio Skills Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to save skill/evidence" }, { status: 500 });
  }
}
