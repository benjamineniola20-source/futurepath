-- Standalone creator artifacts for the ScholarStep Learning Centre.
begin;

create table if not exists public.learning_artifacts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 140),
  description text not null default '',
  category text not null default 'Study material',
  file_path text not null unique,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null check (file_size > 0 and file_size <= 26214400),
  status text not null default 'published' check (status in ('published','archived')),
  created_at timestamptz not null default now()
);

create index if not exists learning_artifacts_published_created_idx
  on public.learning_artifacts(status, created_at desc);
create index if not exists learning_artifacts_creator_created_idx
  on public.learning_artifacts(creator_id, created_at desc);

alter table public.learning_artifacts enable row level security;
revoke all on public.learning_artifacts from anon;
grant select, insert, update, delete on public.learning_artifacts to authenticated;

drop policy if exists "Published artifacts are discoverable" on public.learning_artifacts;
create policy "Published artifacts are discoverable"
on public.learning_artifacts for select to authenticated
using (status = 'published' or creator_id = (select auth.uid()) or public.is_platform_admin());

drop policy if exists "Approved teachers publish own artifacts" on public.learning_artifacts;
create policy "Approved teachers publish own artifacts"
on public.learning_artifacts for insert to authenticated
with check (
  creator_id = (select auth.uid())
  and public.is_approved_teacher()
  and status = 'published'
);

drop policy if exists "Creators update own artifacts" on public.learning_artifacts;
create policy "Creators update own artifacts"
on public.learning_artifacts for update to authenticated
using (creator_id = (select auth.uid()) and public.is_approved_teacher())
with check (creator_id = (select auth.uid()) and public.is_approved_teacher());

drop policy if exists "Creators delete own artifacts" on public.learning_artifacts;
create policy "Creators delete own artifacts"
on public.learning_artifacts for delete to authenticated
using (creator_id = (select auth.uid()) and public.is_approved_teacher());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'learning-artifacts',
  'learning-artifacts',
  false,
  26214400,
  array[
    'application/pdf','application/epub+zip','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain','image/png','image/jpeg','image/webp',
    'audio/mpeg','audio/mp4','audio/wav','video/mp4','video/webm',
    'application/octet-stream'
  ]
)
on conflict (id) do update
set public = false, file_size_limit = 26214400;

drop policy if exists "Creators upload artifact files" on storage.objects;
create policy "Creators upload artifact files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'learning-artifacts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_approved_teacher()
);

drop policy if exists "Readers access published artifact files" on storage.objects;
create policy "Readers access published artifact files"
on storage.objects for select to authenticated
using (
  bucket_id = 'learning-artifacts'
  and exists (
    select 1 from public.learning_artifacts a
    where a.file_path = storage.objects.name
      and (a.status = 'published' or a.creator_id = (select auth.uid()) or public.is_platform_admin())
  )
);

drop policy if exists "Creators delete own artifact files" on storage.objects;
create policy "Creators delete own artifact files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'learning-artifacts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.is_approved_teacher()
);

commit;
