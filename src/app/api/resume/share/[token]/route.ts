import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  try {
    const token = (params.token || "").trim();
    if (!token || token.length < 16) {
      return NextResponse.json({ success: false, error: "Invalid token" }, { status: 400 });
    }

    const { rows } = await queryDb<{
      id: string;
      is_active: boolean;
      expires_at: string | null;
      revoked_at: string | null;
      title: string;
      target_role: string;
      template_id: string;
      content: unknown;
    }>(
      `SELECT l.id, l.is_active, l.expires_at, l.revoked_at, r.title, r.target_role, r.template_id, r.content
       FROM public.resume_share_links l
       JOIN public.resumes r ON r.id = l.resume_id
       WHERE l.token = $1 LIMIT 1`,
      [token]
    );

    const link = rows[0];
    if (!link || !link.is_active || link.revoked_at) {
      return NextResponse.json({ success: false, error: "Share link has been revoked or does not exist" }, { status: 404 });
    }
    if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
      return NextResponse.json({ success: false, error: "Share link has expired" }, { status: 410 });
    }

    await queryDb(`UPDATE public.resume_share_links SET view_count = view_count + 1 WHERE id = $1::uuid`, [link.id]);

    return NextResponse.json({
      success: true,
      resume: {
        title: link.title,
        targetRole: link.target_role,
        templateId: link.template_id,
        content: link.content,
      },
    });
  } catch (err) {
    console.error("[Resume Share View Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load shared resume" }, { status: 500 });
  }
}
