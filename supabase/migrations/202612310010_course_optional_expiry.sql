alter table public.courses
  add column if not exists expires_at timestamptz null;

comment on column public.courses.expires_at is
  'Optional course availability cutoff. NULL means no expiry.';

create index if not exists courses_published_expiry_idx
  on public.courses (expires_at)
  where status = 'published' and expires_at is not null;
