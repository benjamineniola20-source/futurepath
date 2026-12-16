-- ScholarStep teacher verification details and private evidence storage.
begin;

alter table public.teacher_profiles
  add column if not exists qualification_institution text not null default '',
  add column if not exists teaching_experience text not null default '',
  add column if not exists sample_lesson_url text not null default '',
  add column if not exists verification_document_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-verification-documents', 'teacher-verification-documents', false, 10485760,
        array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update
set public = false, file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png'];

drop policy if exists "Applicants upload own verification evidence" on storage.objects;
create policy "Applicants upload own verification evidence"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'teacher-verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Applicants and admins read verification evidence" on storage.objects;
create policy "Applicants and admins read verification evidence"
on storage.objects for select to authenticated
using (
  bucket_id = 'teacher-verification-documents'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_platform_admin()
  )
);

drop policy if exists "Applicants replace own verification evidence" on storage.objects;
create policy "Applicants replace own verification evidence"
on storage.objects for update to authenticated
using (
  bucket_id = 'teacher-verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'teacher-verification-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
