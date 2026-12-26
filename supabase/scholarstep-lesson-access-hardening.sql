-- Restrict lesson content to enrolled students, course owners and admins.
-- Students can only read published lessons; published preview lessons are visible
-- to signed-in students before enrolment.
drop policy if exists "Published lessons or course owners can read" on public.course_lessons;
drop policy if exists "Enrolled students or course owners can read lessons" on public.course_lessons;
create policy "Enrolled students or course owners can read lessons"
on public.course_lessons for select to authenticated
using (
  exists (
    select 1 from public.courses c
    where c.id = course_id
      and (
        c.teacher_id = (select auth.uid())
        or public.is_platform_admin()
        or (
          course_lessons.status = 'published'
          and c.status = 'published'
          and (
            exists (
              select 1 from public.course_enrollments e
              where e.course_id = c.id and e.student_id = (select auth.uid())
            )
            or course_lessons.is_preview = true
          )
        )
      )
  )
);
