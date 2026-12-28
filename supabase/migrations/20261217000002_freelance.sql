-- Freelance data is accessed exclusively by authenticated server routes.
create table public.freelance_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null, intro text not null default '', skills text[] not null default '{}',
 portfolio_url text, availability text not null default 'unavailable',
 business_name text not null default '', contact_email text not null default '',
 adult_attested_at timestamptz, mentor_status text not null default 'none'
 check (mentor_status in ('none','pending','approved','declined')),
 mentor_experience text not null default '', updated_at timestamptz not null default now()
);
create table public.freelance_admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table public.freelance_categories (
 id text primary key, label text not null, active boolean not null default true
);
insert into public.freelance_categories(id,label) values
 ('design','Graphic design'),('video','Video editing'),('web','Website development'),('writing','Content writing');
create table public.freelance_settings (
 singleton boolean primary key default true check(singleton),
 fee_bps integer not null default 0 check(fee_bps between 0 and 10000)
);
insert into public.freelance_settings(singleton) values(true);
create table public.freelance_projects (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references auth.users(id),
 freelancer_id uuid references auth.users(id), mentor_id uuid references auth.users(id),
 title text not null, description text not null, listing_summary text, category_id text not null references public.freelance_categories(id),
 budget_paise bigint not null check(budget_paise > 0), fee_bps integer not null check(fee_bps between 0 and 10000),
 deadline date not null, revision_limit integer not null default 2 check(revision_limit between 0 and 10),
 revisions_used integer not null default 0,
 status text not null default 'submitted' check(status in ('submitted','under review','assigned','in progress','delivered','revision requested','completed','cancelled')),
 approved_listing boolean not null default false,
 client_payment text not null default 'unpaid' check(client_payment in ('unpaid','pending','paid','refunded')),
 payout_status text not null default 'not due' check(payout_status in ('not due','pending','paid','failed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.freelance_projects(client_id);
create index on public.freelance_projects(freelancer_id);
create table public.freelance_applications (
 project_id uuid not null references public.freelance_projects(id) on delete cascade,
 user_id uuid not null references auth.users(id), message text not null,
 created_at timestamptz not null default now(), primary key(project_id,user_id)
);
create table public.freelance_events (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.freelance_projects(id) on delete cascade,
 author_id uuid not null references auth.users(id), kind text not null, body text not null,
 created_at timestamptz not null default now()
);
create table public.freelance_files (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.freelance_projects(id) on delete cascade,
 uploader_id uuid not null references auth.users(id), object_path text not null unique,
 filename text not null, content_type text not null, created_at timestamptz not null default now()
);
create table public.freelance_orders (
 order_id text primary key, project_id uuid not null references public.freelance_projects(id),
 amount_paise bigint not null check(amount_paise>0), payment_id text unique,
 status text not null default 'created' check(status in ('created','captured','refunded')),
 created_at timestamptz not null default now()
);
create unique index freelance_one_open_order on public.freelance_orders(project_id) where status='created';
create table public.freelance_payouts (
 project_id uuid primary key references public.freelance_projects(id), reference text not null unique,
 recorded_by uuid not null references auth.users(id), recorded_at timestamptz not null default now()
);
create table public.freelance_reviews (
 project_id uuid not null references public.freelance_projects(id), author_id uuid not null references auth.users(id),
 rating integer not null check(rating between 1 and 5), body text not null, created_at timestamptz not null default now(),
 primary key(project_id,author_id)
);
create table public.freelance_support (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 project_id uuid references public.freelance_projects(id), kind text not null check(kind in ('support','report','dispute')),
 body text not null, status text not null default 'open', created_at timestamptz not null default now()
);
create table public.freelance_policies (
 slug text primary key, title text not null, body text not null
);
insert into public.freelance_policies values
 ('privacy','Privacy','Project details and files are visible to authorized participants and Edworld administrators. Contact office@edworld.co.in for privacy requests.'),
 ('terms','Terms','Use this service for lawful, original professional work. Business terms require review before launch.'),
 ('cancellation','Cancellation','Contact support to request cancellation. An administrator will review the request and project status.'),
 ('refund','Refunds','Contact support to request a refund. Refund eligibility and processing require business review.'),
 ('acceptable-use','Acceptable use','Tutoring and educational feedback are welcome. Completing graded assignments or exams for someone else is prohibited.');
-- No direct browser access. All access goes through verified server routes.
do $$ declare t text; begin
 foreach t in array array['freelance_profiles','freelance_admins','freelance_categories','freelance_settings','freelance_projects','freelance_applications','freelance_events','freelance_files','freelance_orders','freelance_payouts','freelance_reviews','freelance_support','freelance_policies'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('freelance-private','freelance-private',false,5242880,array['application/pdf','image/png','image/jpeg'])
 on conflict(id) do nothing;


-- Prevent any existing permissive storage policy from exposing this bucket.
create policy freelance_private_no_client_access on storage.objects
 as restrictive for all to anon, authenticated
 using (bucket_id <> 'freelance-private')
 with check (bucket_id <> 'freelance-private');
