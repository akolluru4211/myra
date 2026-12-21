-- Remove only the revoked login created for the production access check.
delete from edworld_private.event_viewers
where email='access-447164aa-7@edworld.test' and disabled and session_digest is null;

-- The internal payment check must stay private even if published by mistake.
create or replace view edworld_private.employee_event_counts as
    select e.title,e.event_date as event_date,
    count(r.id) as teams,count(r.id) filter(where r.project_url is not null) as projects,
    coalesce(sum(greatest(1, (select count(*) from public.edthon_members m where m.entry_id=r.id and m.verified_at is not null)))
      filter(where r.id is not null),0) as participants
    from public.edthon_events e left join public.edthon_entries r on e.id=r.event_id
      and r.registered_at is not null and r.refunded_at is null
    where e.is_visible and e.invitee_id is null
      and e.id <> '2b099b14-b600-417e-ade0-0933e7713172'
    group by e.id;
revoke all on edworld_private.employee_event_counts from public, anon, authenticated;
