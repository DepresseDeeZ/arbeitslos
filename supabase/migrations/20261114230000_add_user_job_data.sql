create table if not exists public.saved_jobs (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id text not null,
  job_data jsonb not null check (jsonb_typeof(job_data) = 'object'),
  saved_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create table if not exists public.applications (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id text not null,
  job_data jsonb not null check (jsonb_typeof(job_data) = 'object'),
  status text not null default 'Planning'
    check (status in ('Planning', 'Applied', 'Interview', 'Offer', 'Closed')),
  notes text not null default '',
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create index if not exists saved_jobs_user_saved_at_idx
  on public.saved_jobs (user_id, saved_at desc);

create index if not exists applications_user_added_at_idx
  on public.applications (user_id, added_at desc);

alter table public.saved_jobs enable row level security;
alter table public.applications enable row level security;

revoke all on public.saved_jobs from public, anon, authenticated;
revoke all on public.applications from public, anon, authenticated;
grant select, insert, update, delete on public.saved_jobs to authenticated;
grant select, insert, update, delete on public.applications to authenticated;

drop policy if exists "Users can read their saved jobs" on public.saved_jobs;
create policy "Users can read their saved jobs"
  on public.saved_jobs for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can save their own jobs" on public.saved_jobs;
create policy "Users can save their own jobs"
  on public.saved_jobs for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their saved jobs" on public.saved_jobs;
create policy "Users can update their saved jobs"
  on public.saved_jobs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their saved jobs" on public.saved_jobs;
create policy "Users can remove their saved jobs"
  on public.saved_jobs for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their applications" on public.applications;
create policy "Users can read their applications"
  on public.applications for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own applications" on public.applications;
create policy "Users can create their own applications"
  on public.applications for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their applications" on public.applications;
create policy "Users can update their applications"
  on public.applications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their applications" on public.applications;
create policy "Users can remove their applications"
  on public.applications for delete to authenticated
  using ((select auth.uid()) = user_id);
