import { queryDb } from '@/lib/db-server';
import { eventId } from '@/app/ed-thon/january';

// Derived from the existing organiser decision and issued passport; no duplicate credential records.
export async function studentCredentials(userId: string) {
  const { rows } = await queryDb(`select m.id as member_id,m.full_name,r.team_name,e.title as event,
    r.final_result,r.decided_at,i.id as issue_id,i.version as passport_version
    from public.edthon_members m join public.edthon_entries r on r.id=m.entry_id
    join public.edthon_events e on e.id=r.event_id
    left join lateral (select id,version from public.edthon_passport_issues where member_id=m.id order by version desc limit 1) i on true
    where m.user_id=$1 and r.event_id=$2 and m.verified_at is not null and r.refunded_at is null
    and coalesce(r.team_name,'') not in ('EdWorld QA launch check 20261222','QA Career Passport verification 20261227')
    and ((r.final_result in ('winner','participation') and r.decided_at is not null) or i.id is not null)
    order by r.decided_at desc nulls last,m.id limit 50`, [userId, eventId]);
  return rows.map(row => ({
    memberId: row.member_id, name: row.full_name, team: row.team_name, event: row.event,
    award: row.decided_at && ['winner', 'participation'].includes(row.final_result) ? row.final_result : null,
    issuedAt: row.decided_at, passportId: row.issue_id, passportVersion: row.passport_version,
  }));
}
