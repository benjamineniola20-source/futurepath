-- ScholarStep provider-independent teacher finance foundation.
-- Applied to the connected Supabase project as migration:
-- scholarstep_teacher_finance_foundation
-- All amounts are integer kobo. Payment and payout processing remain disabled.
-- Never store raw bank account numbers or provider secrets in these tables.

create table if not exists public.teacher_wallet_accounts (
  teacher_id uuid primary key references auth.users(id) on delete restrict,
  currency text not null default 'NGN' check (currency = 'NGN'),
  created_at timestamptz not null default now()
);

create table if not exists public.teacher_payout_accounts (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete restrict,
  provider text not null,
  provider_account_ref text,
  bank_code text,
  bank_name text,
  account_name text,
  masked_account_number text,
  account_last4 text check (account_last4 is null or account_last4 ~ '^[0-9]{4}$'),
  status text not null default 'pending' check (status in ('pending','verified','disabled')),
  is_default boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payout_account_verified_fields check (
    status <> 'verified' or (verified_at is not null and account_name is not null)
  )
);
create index if not exists teacher_payout_accounts_teacher_idx
  on public.teacher_payout_accounts(teacher_id, created_at desc);
create unique index if not exists teacher_payout_accounts_one_default_idx
  on public.teacher_payout_accounts(teacher_id) where is_default and status = 'verified';

create table if not exists public.finance_payments (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_payment_ref text,
  idempotency_key text not null unique,
  course_id uuid not null references public.courses(id) on delete restrict,
  student_id uuid not null references auth.users(id) on delete restrict,
  teacher_id uuid not null references auth.users(id) on delete restrict,
  currency text not null default 'NGN' check (currency = 'NGN'),
  gross_amount_kobo bigint not null check (gross_amount_kobo > 0),
  platform_commission_kobo bigint not null default 0 check (platform_commission_kobo >= 0),
  gateway_fee_kobo bigint not null default 0 check (gateway_fee_kobo >= 0),
  teacher_net_kobo bigint not null check (teacher_net_kobo >= 0),
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded','chargeback')),
  paid_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_payment_split_valid check (
    platform_commission_kobo + gateway_fee_kobo + teacher_net_kobo <= gross_amount_kobo
  )
);
create unique index if not exists finance_payments_provider_ref_idx
  on public.finance_payments(provider, provider_payment_ref)
  where provider_payment_ref is not null;
create index if not exists finance_payments_teacher_idx
  on public.finance_payments(teacher_id, created_at desc);
create index if not exists finance_payments_student_idx
  on public.finance_payments(student_id, created_at desc);

create table if not exists public.teacher_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete restrict,
  payout_account_id uuid not null references public.teacher_payout_accounts(id) on delete restrict,
  amount_kobo bigint not null check (amount_kobo > 0),
  status text not null default 'requested'
    check (status in ('requested','approved','processing','paid','failed','cancelled')),
  idempotency_key text not null unique,
  provider_transfer_ref text,
  failure_reason text,
  requested_at timestamptz not null default now(),
  processed_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists teacher_withdrawals_teacher_idx
  on public.teacher_withdrawal_requests(teacher_id, requested_at desc);
create unique index if not exists teacher_withdrawals_provider_ref_idx
  on public.teacher_withdrawal_requests(provider_transfer_ref)
  where provider_transfer_ref is not null;

-- Append-only ledger. Bucket transfers use paired debit/credit rows.
create table if not exists public.teacher_wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete restrict,
  payment_id uuid references public.finance_payments(id) on delete restrict,
  withdrawal_request_id uuid references public.teacher_withdrawal_requests(id) on delete restrict,
  source_type text not null check (source_type in ('course_sale','withdrawal','maintenance_fee','refund','chargeback','admin_adjustment')),
  source_id uuid,
  entry_type text not null check (entry_type in (
    'sale_pending','sale_available','pending_to_available','withdrawal_hold',
    'withdrawal_paid','withdrawal_release','maintenance_fee','refund',
    'chargeback','admin_adjustment'
  )),
  bucket text not null check (bucket in ('pending','available','held')),
  direction text not null check (direction in ('credit','debit')),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  idempotency_key text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists teacher_wallet_ledger_teacher_idx
  on public.teacher_wallet_ledger(teacher_id, created_at desc);
create index if not exists teacher_wallet_ledger_source_idx
  on public.teacher_wallet_ledger(source_type, source_id);

create table if not exists public.teacher_maintenance_fee_charges (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete restrict,
  amount_kobo bigint not null check (amount_kobo >= 0),
  period_start date not null,
  period_end date not null,
  status text not null default 'pending' check (status in ('pending','charged','waived','failed')),
  ledger_entry_id uuid references public.teacher_wallet_ledger(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint maintenance_period_valid check (period_end >= period_start),
  unique (teacher_id, period_start, period_end)
);
create index if not exists teacher_maintenance_fee_teacher_idx
  on public.teacher_maintenance_fee_charges(teacher_id, period_start desc);

alter table public.teacher_wallet_accounts enable row level security;
alter table public.teacher_payout_accounts enable row level security;
alter table public.finance_payments enable row level security;
alter table public.teacher_withdrawal_requests enable row level security;
alter table public.teacher_wallet_ledger enable row level security;
alter table public.teacher_maintenance_fee_charges enable row level security;

drop policy if exists "Teachers read own wallet account" on public.teacher_wallet_accounts;
create policy "Teachers read own wallet account" on public.teacher_wallet_accounts
  for select to authenticated using (teacher_id = auth.uid() or public.is_platform_admin());

drop policy if exists "Teachers read own payout accounts" on public.teacher_payout_accounts;
create policy "Teachers read own payout accounts" on public.teacher_payout_accounts
  for select to authenticated using (teacher_id = auth.uid() or public.is_platform_admin());

drop policy if exists "Teachers read own payment records" on public.finance_payments;
create policy "Teachers read own payment records" on public.finance_payments
  for select to authenticated using (
    teacher_id = auth.uid() or student_id = auth.uid() or public.is_platform_admin()
  );

drop policy if exists "Teachers read own withdrawal requests" on public.teacher_withdrawal_requests;
create policy "Teachers read own withdrawal requests" on public.teacher_withdrawal_requests
  for select to authenticated using (teacher_id = auth.uid() or public.is_platform_admin());

drop policy if exists "Teachers read own wallet ledger" on public.teacher_wallet_ledger;
create policy "Teachers read own wallet ledger" on public.teacher_wallet_ledger
  for select to authenticated using (teacher_id = auth.uid() or public.is_platform_admin());

drop policy if exists "Teachers read own maintenance fee records" on public.teacher_maintenance_fee_charges;
create policy "Teachers read own maintenance fee records" on public.teacher_maintenance_fee_charges
  for select to authenticated using (teacher_id = auth.uid() or public.is_platform_admin());

-- No client-side write policies are granted for finance records.
-- Trusted server-side functions must create entries after provider verification.
insert into public.platform_settings(setting_key, setting_value, updated_at)
values (
  'finance_settings',
  jsonb_build_object(
    'payments_enabled', false,
    'payouts_enabled', false,
    'provider', null,
    'currency', 'NGN',
    'platform_commission_percent', 10,
    'maintenance_fee_enabled', false,
    'maintenance_fee_amount_kobo', 0,
    'minimum_withdrawal_kobo', 0
  ),
  now()
)
on conflict (setting_key) do nothing;
