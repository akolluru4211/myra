import { createClient } from "@/lib/supabase/server";
import { validateSession } from "@/lib/otp-service";

export async function resolveVerifiedSession(token?: string | null) {
  try {
    const { data: { user } } = await createClient().auth.getUser();
    if (user) return { userId: user.id, role: undefined };
  } catch {
    // The server-issued legacy session can still be checked independently.
  }

  if (!token || !(token.startsWith("edw_sess_") || token.startsWith("edw_tok_"))) return null;
  const session = validateSession(token);
  return session.valid && session.userId
    ? { userId: session.userId, role: session.role }
    : null;
}

