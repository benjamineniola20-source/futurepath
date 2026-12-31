alter table public.study_resources
  add column if not exists price_ngn numeric(12,2) not null default 0
  check (price_ngn >= 0);

create table if not exists public.platform_payment_settings (
  id integer primary key default 1 check (id = 1),
  bank_name text not null default '',
  account_name text not null default '',
  account_number text not null default '',
  payment_mode text not null default 'bank_transfer'
    check (payment_mode in ('bank_transfer','merchant')),
  merchant_provider text not null default '',
  merchant_public_key text not null default '',
  merchant_enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.platform_payment_settings enable row level security;
drop policy if exists "Authenticated users can view payment instructions" on public.platform_payment_settings;
drop policy if exists "Admins manage payment settings" on public.platform_payment_settings;
create policy "Authenticated users can view payment instructions"
  on public.platform_payment_settings for select to authenticated using (true);
create policy "Admins manage payment settings"
  on public.platform_payment_settings for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

insert into public.platform_payment_settings (id) values (1)
on conflict (id) do nothing;

create table if not exists public.resource_payment_requests (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.study_resources(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  amount_ngn numeric(12,2) not null default 0 check (amount_ngn >= 0),
  sender_name text not null check (char_length(trim(sender_name)) between 2 and 120),
  transaction_reference text not null check (char_length(trim(transaction_reference)) between 2 and 160),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (resource_id, student_id)
);
create index if not exists resource_payment_requests_status_created_idx
  on public.resource_payment_requests(status, created_at desc);
alter table public.resource_payment_requests enable row level security;
drop policy if exists "Students view own resource payment requests" on public.resource_payment_requests;
drop policy if exists "Students submit own resource payment requests" on public.resource_payment_requests;
drop policy if exists "Admins manage resource payment requests" on public.resource_payment_requests;
create policy "Students view own resource payment requests"
  on public.resource_payment_requests for select to authenticated
  using (student_id = (select auth.uid()) or (select private.is_admin()));
create policy "Students submit own resource payment requests"
  on public.resource_payment_requests for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.study_resources r
      where r.id = resource_id and r.published = true and r.price_ngn > 0
    )
  );
create policy "Admins manage resource payment requests"
  on public.resource_payment_requests for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create or replace function public.set_resource_payment_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select r.price_ngn into new.amount_ngn
  from public.study_resources r
  where r.id = new.resource_id and r.published = true and r.price_ngn > 0;
  if new.amount_ngn is null then
    raise exception 'This material is not available for paid access.';
  end if;
  return new;
end;
$$;
drop trigger if exists set_resource_payment_amount_before_insert on public.resource_payment_requests;
create trigger set_resource_payment_amount_before_insert
before insert on public.resource_payment_requests
for each row execute function public.set_resource_payment_amount();

update storage.buckets set public = false where id = 'study-resources';
drop policy if exists "Public read published resource files" on storage.objects;
create policy "Read accessible study resource files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'study-resources'
    and exists (
      select 1
      from public.study_resources r
      where r.storage_path = storage.objects.name
        and r.published = true
        and (
          r.price_ngn = 0
          or (select private.is_admin())
          or exists (
            select 1 from public.resource_payment_requests p
            where p.resource_id = r.id
              and p.student_id = (select auth.uid())
              and p.status = 'approved'
          )
        )
    )
  );
