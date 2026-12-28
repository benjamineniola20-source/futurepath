create table if not exists public.study_plans (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 title text not null default 'My study plan',
 subjects text[] not null default '{}',
 exam_date date,
 study_days text[] not null default '{}',
 minutes_per_day integer not null default 45 check (minutes_per_day between 20 and 120),
 daily_tasks jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.study_plans enable row level security;
drop policy if exists "Students manage own study plans" on public.study_plans;
create policy "Students manage own study plans" on public.study_plans for all to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());

create table if not exists public.study_plan_requests (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 student_name text not null,
 subjects text[] not null default '{}',
 exam_date date,
 study_days text[] not null default '{}',
 minutes_per_day integer not null default 45 check (minutes_per_day between 20 and 120),
 goal text not null default 'Prepare for my exams',
 difficulty text not null,
 status text not null default 'pending' check (status in ('pending','in_progress','completed','declined')),
 admin_response text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.study_plan_requests enable row level security;
drop policy if exists "Students create own study plan requests" on public.study_plan_requests;
create policy "Students create own study plan requests" on public.study_plan_requests for insert to authenticated with check (student_id = auth.uid());
drop policy if exists "Students view own study plan requests" on public.study_plan_requests;
create policy "Students view own study plan requests" on public.study_plan_requests for select to authenticated using (student_id = auth.uid());


-- Use the project's existing private admin-role helper; it is not exposed through the Data API.
revoke all on table public.study_plans, public.study_plan_requests from anon, authenticated;
grant select, insert, update, delete on table public.study_plans to authenticated;
grant select, insert, update on table public.study_plan_requests to authenticated;

drop policy if exists "Admins review study plan requests" on public.study_plan_requests;
create policy "Admins review study plan requests"
on public.study_plan_requests
for select to authenticated
using ((select private.is_admin()));

drop policy if exists "Admins respond to study plan requests" on public.study_plan_requests;
create policy "Admins respond to study plan requests"
on public.study_plan_requests
for update to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create index if not exists study_plan_requests_status_created_idx
on public.study_plan_requests (status, created_at desc);
