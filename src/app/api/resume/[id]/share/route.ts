import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireStudioAuth } from "@/lib/studio/studio-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    const { rows: rRows } = await queryDb<{ user_id: string }>(
      `SELECT user_id FROM public.resumes WHERE id = $1::uuid LIMIT 1`,
      [params.id]
    );
    if (!rRows[0]) return NextResponse.json({ success: false, error: "Resume not found" }, { status: 404 });
    if (rRows[0].user_id !== auth.userId) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const expiresInDays = Math.min(90, Math.max(1, Number(body.expiresInDays || 14)));
    const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000).toISOString();
    const token = crypto.randomBytes(18).toString("hex");

    const { rows } = await queryDb(
      `INSERT INTO public.resume_share_links (resume_id, user_id, token, is_active, expires_at)
       VALUES ($1::uuid, $2::uuid, $3, true, $4)
       RETURNING *`,
      [params.id, auth.userId, token, expiresAt]
    );

    return NextResponse.json({
      success: true,
      shareLink: rows[0],
      sharePath: `/resumes/share/${token}`,
    }, { status: 201 });
  } catch (err) {
    console.error("[Resume Share POST Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to create share link" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = await requireStudioAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    if (!isValidUuid(params.id)) return NextResponse.json({ success: false, error: "Invalid resume ID" }, { status: 400 });

    await queryDb(
      `UPDATE public.resume_share_links
       SET is_active = false, revoked_at = NOW()
       WHERE resume_id = $1::uuid AND user_id = $2::uuid AND is_active = true`,
      [params.id, auth.userId]
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[Resume Share DELETE Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to revoke share links" }, { status: 500 });
  }
}
