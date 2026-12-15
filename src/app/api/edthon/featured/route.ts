import { eventId } from "@/app/ed-thon/january";
import { queryDb } from "@/lib/db-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const {rows:[event]} = await queryDb(`
    select title, poster, registration_deadline as deadline
    from public.edthon_events
    where id=$1 and is_visible and invitee_id is null
      and poster is not null and registration_deadline>now() and ends_at>now()
  `,[eventId]);
  return Response.json(event || null, {headers:{"Cache-Control":"public, max-age=30"}});
}
