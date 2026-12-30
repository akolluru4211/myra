import { actor } from '@/lib/edthon-career/service';
import { queryDb } from '@/lib/db-server';
import { certificate } from '@/lib/edthon-certificate';
import { eventId } from '@/app/ed-thon/january';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  try {
    const user = await actor();
    if (!user) return new Response(null, { status: 401, headers });
    const member = new URL(request.url).searchParams.get('member');
    if (!member || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(member)) return new Response(null, { status: 400, headers });
    const { rows: [row] } = await queryDb(`select m.id,m.full_name,r.final_result,r.project_url is not null as submitted
      from public.edthon_members m join public.edthon_entries r on r.id=m.entry_id
      where m.id=$1 and m.user_id=$2 and r.event_id=$3 and m.verified_at is not null and r.refunded_at is null
      and coalesce(r.team_name,'') not in ('EdWorld QA launch check 20261222','QA Career Passport verification 20261227')
      and r.decided_at is not null and r.final_result in ('winner','participation')`, [member, user.id, eventId]);
    if (!row) return new Response(null, { status: 404, headers });
    const png = await certificate(row.full_name, row.final_result, row.id, row.submitted);
    return new Response(new Uint8Array(png), { headers: { ...headers, 'Content-Type': 'image/png', 'Content-Disposition': 'attachment; filename="EdThon-2027-certificate.png"' } });
  } catch {
    return new Response('Your certificate is temporarily unavailable. Please retry.', { status: 503, headers });
  }
}
