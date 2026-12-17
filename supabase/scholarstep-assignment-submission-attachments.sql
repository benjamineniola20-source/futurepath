-- ScholarStep student assignment attachments and deadline enforcement.
-- Applied to the linked Supabase project as two additive migrations.

begin;
alter table public.assignment_submissions
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_mime_type text,
  add column if not exists attachment_size bigint;

drop policy if exists "Enrolled students submit assignments" on public.assignment_submissions;
create policy "Enrolled students submit assignments"
on public.assignment_submissions for insert to authenticated
with check (
  student_id = (select auth.uid())
  and score is null and feedback is null and graded_at is null and graded_by is null
  and (attachment_path is null or attachment_path like ('submissions/' || assignment_id::text || '/' || (select auth.uid())::text || '/%'))
  and exists (
    select 1 from public.course_assignments a
    join public.course_enrollments e on e.course_id = a.course_id
    where a.id = assignment_submissions.assignment_id
      and a.status = 'published'
      and (a.due_at is null or a.due_at >= now())
      and e.student_id = (select auth.uid())
  )
);

drop policy if exists "Students edit ungraded submissions" on public.assignment_submissions;
create policy "Students edit ungraded submissions"
on public.assignment_submissions for update to authenticated
using (
  student_id = (select auth.uid()) and score is null and graded_at is null
  and exists (
    select 1 from public.course_assignments a
    where a.id = assignment_submissions.assignment_id
      and a.status = 'published'
      and (a.due_at is null or a.due_at >= now())
  )
)
with check (
  student_id = (select auth.uid()) and score is null and feedback is null
  and graded_at is null and graded_by is null
  and (attachment_path is null or attachment_path like ('submissions/' || assignment_id::text || '/' || (select auth.uid())::text || '/%'))
);

drop policy if exists "ScholarStep students upload assignment submissions" on storage.objects;
create policy "ScholarStep students upload assignment submissions"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'scholarstep-course-files'
  and (storage.foldername(name))[1] = 'submissions'
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and exists (
    select 1 from public.course_assignments a
    join public.course_enrollments e on e.course_id = a.course_id
    where a.id::text = (storage.foldername(name))[2]
      and a.status = 'published'
      and (a.due_at is null or a.due_at >= now())
      and e.student_id = (select auth.uid())
  )
);

drop policy if exists "ScholarStep course members read assignment submissions files" on storage.objects;
create policy "ScholarStep course members read assignment submissions files"
on storage.objects for select to authenticated
using (
  bucket_id = 'scholarstep-course-files'
  and (storage.foldername(name))[1] = 'submissions'
  and exists (
    select 1 from public.assignment_submissions s
    join public.course_assignments a on a.id = s.assignment_id
    join public.courses c on c.id = a.course_id
    where s.attachment_path = objects.name
      and (
        s.student_id = (select auth.uid())
        or c.teacher_id = (select auth.uid())
        or public.is_platform_admin()
      )
  )
);

drop policy if exists "ScholarStep students delete own ungraded assignment files" on storage.objects;
create policy "ScholarStep students delete own ungraded assignment files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'scholarstep-course-files'
  and (storage.foldername(name))[1] = 'submissions'
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and exists (
    select 1 from public.course_assignments a
    join public.course_enrollments e on e.course_id = a.course_id
    where a.id::text = (storage.foldername(name))[2]
      and e.student_id = (select auth.uid())
  )
);
commit;