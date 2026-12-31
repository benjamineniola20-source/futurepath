create table if not exists public.teacher_maintenance_settings (
 id integer primary key default 1 check (id=1),
 monthly_fee_ngn numeric(12,2) not null default 0 check(monthly_fee_ngn>=0),
 grace_period_days integer not null default 7 check(grace_period_days between 0 and 31),
 enabled boolean not null default false,
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now()
);
insert into public.teacher_maintenance_settings(id) values(1) on conflict(id) do nothing;
create table if not exists public.teacher_maintenance_subscriptions (
 teacher_id uuid primary key references auth.users(id) on delete cascade,
 status text not null default 'not_started' check(status in ('not_started','pending_payment','active','past_due','expired','waived')),
 current_period_start timestamptz,current_period_end timestamptz,grace_period_end timestamptz,last_payment_at timestamptz,
 admin_note text not null default '',updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.teacher_maintenance_payments (
 id uuid primary key default gen_random_uuid(),teacher_id uuid not null references auth.users(id) on delete cascade,
 amount_ngn numeric(12,2) not null check(amount_ngn>0),sender_name text not null,transaction_reference text not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),admin_note text not null default '',
 reviewed_by uuid references auth.users(id) on delete set null,reviewed_at timestamptz,created_at timestamptz not null default now(),
 unique(transaction_reference)
);
alter table public.teacher_maintenance_settings enable row level security;
alter table public.teacher_maintenance_subscriptions enable row level security;
alter table public.teacher_maintenance_payments enable row level security;
drop policy if exists "Authenticated users read teacher maintenance settings" on public.teacher_maintenance_settings;
create policy "Authenticated users read teacher maintenance settings" on public.teacher_maintenance_settings for select to authenticated using(true);
drop policy if exists "Admins manage teacher maintenance settings" on public.teacher_maintenance_settings;
create policy "Admins manage teacher maintenance settings" on public.teacher_maintenance_settings for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
drop policy if exists "Teachers read own maintenance subscription" on public.teacher_maintenance_subscriptions;
create policy "Teachers read own maintenance subscription" on public.teacher_maintenance_subscriptions for select to authenticated using(teacher_id=(select auth.uid()) or public.is_platform_admin());
drop policy if exists "Admins manage maintenance subscriptions" on public.teacher_maintenance_subscriptions;
create policy "Admins manage maintenance subscriptions" on public.teacher_maintenance_subscriptions for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
drop policy if exists "Teachers read own maintenance payments" on public.teacher_maintenance_payments;
create policy "Teachers read own maintenance payments" on public.teacher_maintenance_payments for select to authenticated using(teacher_id=(select auth.uid()) or public.is_platform_admin());
drop policy if exists "Teachers submit own maintenance payment" on public.teacher_maintenance_payments;
create policy "Teachers submit own maintenance payment" on public.teacher_maintenance_payments for insert to authenticated with check(teacher_id=(select auth.uid()) and status='pending' and reviewed_by is null and reviewed_at is null and exists(select 1 from public.teacher_profiles tp where tp.user_id=(select auth.uid()) and tp.application_status='approved'));
drop policy if exists "Admins manage maintenance payments" on public.teacher_maintenance_payments;
create policy "Admins manage maintenance payments" on public.teacher_maintenance_payments for all to authenticated using(public.is_platform_admin()) with check(public.is_platform_admin());
grant select on public.teacher_maintenance_settings,public.teacher_maintenance_subscriptions to authenticated;
grant select,insert,update on public.teacher_maintenance_payments to authenticated;
