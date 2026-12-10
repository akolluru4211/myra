import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { isValidUuid, requireCollabAuth } from "@/lib/collab/collab-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { rows } = await queryDb(
      `SELECT * FROM public.user_notifications WHERE user_id = $1::uuid ORDER BY created_at DESC LIMIT 40`,
      [auth.userId]
    );
    const unreadCount = rows.filter((r: any) => !r.is_read).length;

    return NextResponse.json({ success: true, notifications: rows, unreadCount });
  } catch (err: any) {
    console.error("[Notifications GET Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to load notifications" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireCollabAuth(req);
    if (!auth) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (body.markAllRead) {
      await queryDb(`UPDATE public.user_notifications SET is_read = true WHERE user_id = $1::uuid`, [auth.userId]);
      return NextResponse.json({ success: true });
    }
    if (isValidUuid(body.notificationId)) {
      await queryDb(
        `UPDATE public.user_notifications SET is_read = true WHERE id = $1::uuid AND user_id = $2::uuid`,
        [body.notificationId, auth.userId]
      );
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ success: false, error: "Specify notificationId or markAllRead" }, { status: 400 });
  } catch (err: any) {
    console.error("[Notifications PATCH Error]:", err);
    return NextResponse.json({ success: false, error: "Failed to update notifications" }, { status: 500 });
  }
}
