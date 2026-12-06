import type { NextRequest } from "next/server";
import { resolveVerifiedSession } from "@/lib/auth/verified-session";

export async function resolveMyraUser(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get("edworld_session")?.value ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const session = await resolveVerifiedSession(token);
  return session?.userId ?? null;
}
