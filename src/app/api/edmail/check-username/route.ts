import { NextRequest, NextResponse } from "next/server";
import { resolveServerSessionUserId } from "@/lib/auth/server-session";
import { checkEdMailAvailability, validateEdMailUsername } from "@/lib/edmail/edmail-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get("username") || "";
    const userId = await resolveServerSessionUserId(req);

    const val = validateEdMailUsername(username);
    if (!val.valid) {
      return NextResponse.json({
        available: false,
        error: val.error,
        normalized: val.normalized,
      });
    }

    const result = await checkEdMailAvailability(val.normalized, userId ?? undefined);
    return NextResponse.json({
      available: result.available,
      normalized: val.normalized,
      error: result.reason,
      address: `${val.normalized}@edworld.co.in`,
    });
  } catch {
    return NextResponse.json(
      { available: false, error: "Failed to check username availability" },
      { status: 500 }
    );
  }
}
