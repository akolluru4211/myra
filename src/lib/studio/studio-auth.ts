import { NextRequest } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
import { isValidUuid, sanitizeHttpsUrl, sanitizeStringArray, sanitizeText } from "@/lib/collab/collab-server";

export { isValidUuid, sanitizeHttpsUrl, sanitizeStringArray, sanitizeText };

export async function requireStudioAuth(req: NextRequest) {
  const auth = await resolveAuthenticatedUser(req);
  if (!auth?.userId || !isValidUuid(auth.userId)) return null;
  return auth;
}

export function wrapUntrustedInput(label: string, text: string, maxLen = 12000): string {
  const cleaned = (text || "").replace(/<\/?untrusted_data[^>]*>/gi, "").slice(0, maxLen);
  return `<untrusted_data label="${sanitizeText(label, 60)}">\n${cleaned}\n</untrusted_data>`;
}
