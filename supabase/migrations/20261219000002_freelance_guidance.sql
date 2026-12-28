alter table public.freelance_projects add column if not exists portfolio_consent boolean not null default false;
create table public.freelance_drafts (
 user_id uuid primary key, content jsonb not null, updated_at timestamptz not null default now()
);
create table public.freelance_packages (
 id uuid primary key default gen_random_uuid(), title text not null, category_id text not null references public.freelance_categories(id),
 inclusions text not null, exclusions text not null, prerequisites text not null, price_paise bigint not null check(price_paise>0),
 delivery_days integer not null check(delivery_days between 1 and 365), revisions integer not null check(revisions between 0 and 10),
 active boolean not null default false
);
create table public.freelance_scope_changes (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.freelance_projects(id),
 proposed_by uuid not null, body text not null, status text not null default 'pending' check(status in ('pending','accepted','declined')),
 decided_by uuid, created_at timestamptz not null default now(), decided_at timestamptz
);
do $$ declare t text; begin
 foreach t in array array['freelance_drafts','freelance_packages','freelance_scope_changes'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
 end loop;
end $$;
alter table public.freelance_projects add column if not exists rehire_project_id uuid references public.freelance_projects(id);
