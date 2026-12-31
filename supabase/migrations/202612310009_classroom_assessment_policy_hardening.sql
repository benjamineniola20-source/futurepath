drop policy if exists "Teachers manage own assessment questions" on public.classroom_assessment_questions;
create policy "Approved teachers manage own assessment questions"
on public.classroom_assessment_questions for all to authenticated
using (
  exists (
    select 1 from public.classroom_assessments a
    join public.teacher_profiles tp on tp.user_id=a.teacher_id
    where a.id=classroom_assessment_questions.assessment_id
      and a.teacher_id=(select auth.uid())
      and tp.application_status='approved'
  )
)
with check (
  exists (
    select 1 from public.classroom_assessments a
    join public.teacher_profiles tp on tp.user_id=a.teacher_id
    where a.id=classroom_assessment_questions.assessment_id
      and a.teacher_id=(select auth.uid())
      and tp.application_status='approved'
  )
);

drop policy if exists "Students view published classroom assessments for their class" on public.classroom_assessments;
create policy "Students view published classroom assessments for their class"
on public.classroom_assessments for select to authenticated
using (
  status = 'published'
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'student'
      and (
        coalesce(trim(class_group),'') = ''
        or lower(trim(class_group)) in ('all','all students')
        or lower(trim(class_group)) = lower(coalesce(p.class_level,''))
        or lower(trim(class_group)) = lower(coalesce(p.student_stream,''))
      )
  )
);
