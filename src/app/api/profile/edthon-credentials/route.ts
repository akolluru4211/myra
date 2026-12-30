import { actor } from '@/lib/edthon-career/service';
import { studentCredentials } from '@/lib/edthon-career/credentials';

export const dynamic = 'force-dynamic';
export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const user = await actor();
    if (!user) return Response.json({ error: 'Sign in to see your credentials.' }, { status: 401, headers });
    return Response.json({ credentials: await studentCredentials(user.id) }, { headers });
  } catch {
    return Response.json({ error: 'Credentials are temporarily unavailable. Please retry.' }, { status: 503, headers });
  }
}
