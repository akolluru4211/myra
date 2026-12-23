begin;
create table public.edthon_rubrics (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.edthon_events(id),
 version int not null check(version>0), criteria jsonb not null, published_at timestamptz,
 created_by uuid not null references auth.users(id), unique(event_id,version)
);
create unique index edthon_one_published_rubric on public.edthon_rubrics(event_id) where published_at is not null;
create table public.edthon_contribution_records (
 member_id uuid primary key references public.edthon_members(id) on delete cascade,
 content jsonb not null default '{}'::jsonb, version int not null default 1,
 entered_by uuid not null references auth.users(id), confirmed_at timestamptz, updated_at timestamptz not null default now()
);
create table public.edthon_contribution_history (
 member_id uuid not null references public.edthon_members(id) on delete cascade, version int not null,
 content jsonb not null, entered_by uuid not null references auth.users(id), confirmed_at timestamptz,
 recorded_at timestamptz not null default now(), primary key(member_id,version)
);
create table public.edthon_review_assignments (
 entry_id uuid not null references public.edthon_entries(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id), assigned_by uuid not null references auth.users(id),
 primary key(entry_id,reviewer_id)
);
create table public.edthon_career_reviews (
 id uuid primary key default gen_random_uuid(), entry_id uuid not null references public.edthon_entries(id) on delete cascade,
 member_id uuid references public.edthon_members(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id), rubric_id uuid not null references public.edthon_rubrics(id),
 evidence_version text not null, content jsonb not null, state text not null check(state in ('draft','submitted','published')),
 reviewed_at timestamptz, published_at timestamptz, published_by uuid references auth.users(id),
 share_reviewer_name boolean not null default false, invalidated_at timestamptz
);
create table public.edthon_passport_notes (
 member_id uuid primary key references public.edthon_members(id) on delete cascade,
 summary text not null default '', resume_bullet text not null default '', next_step text not null default '', course text not null default ''
);
create table public.edthon_passport_issues (
 id uuid primary key default gen_random_uuid(), member_id uuid not null references public.edthon_members(id) on delete cascade,
 version int not null check(version>0), snapshot jsonb not null, fingerprint text not null,
 issued_by uuid not null references auth.users(id), issued_at timestamptz not null default now(),
 unique(member_id,version), unique(member_id,fingerprint)
);
create table public.edthon_passport_shares (
 token_hash text primary key, issue_id uuid not null references public.edthon_passport_issues(id) on delete cascade,
 created_at timestamptz not null default now(), revoked_at timestamptz
);
create function public.edthon_invalidate_career_reviews() returns trigger language plpgsql as $$
begin
 if TG_TABLE_NAME='edthon_entries' then
   if new.project_url is distinct from old.project_url or new.submitted_at is distinct from old.submitted_at or new.deck_version is distinct from old.deck_version then
     update public.edthon_career_reviews set invalidated_at=now() where entry_id=new.id and invalidated_at is null;
   end if;
 else
   update public.edthon_career_reviews set invalidated_at=now() where member_id=new.member_id and invalidated_at is null;
 end if;
 return new;
end $$;
create trigger edthon_project_review_invalidation after update on public.edthon_entries for each row execute function public.edthon_invalidate_career_reviews();
create trigger edthon_individual_review_invalidation after update on public.edthon_contribution_records for each row execute function public.edthon_invalidate_career_reviews();
alter table public.edthon_rubrics enable row level security;
alter table public.edthon_contribution_records enable row level security;
alter table public.edthon_contribution_history enable row level security;
alter table public.edthon_review_assignments enable row level security;
alter table public.edthon_career_reviews enable row level security;
alter table public.edthon_passport_notes enable row level security;
alter table public.edthon_passport_issues enable row level security;
alter table public.edthon_passport_shares enable row level security;
revoke all on public.edthon_rubrics,public.edthon_contribution_records,public.edthon_contribution_history,public.edthon_review_assignments,public.edthon_career_reviews,public.edthon_passport_notes,public.edthon_passport_issues,public.edthon_passport_shares from public,anon,authenticated;
commit;
