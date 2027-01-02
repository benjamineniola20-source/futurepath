drop policy if exists "Students create own course ratings" on public.course_ratings;
drop policy if exists "Students update own course ratings" on public.course_ratings;
drop policy if exists "Students create own course reactions" on public.course_reactions;
drop policy if exists "Students update own course reactions" on public.course_reactions;

create policy "Completed students create own course ratings"
on public.course_ratings for insert to authenticated
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
  and exists (select 1 from public.course_enrollments e where e.course_id = course_ratings.course_id and e.student_id = (select auth.uid()))
  and exists (select 1 from public.course_lessons l where l.course_id = course_ratings.course_id and l.status = 'published')
  and not exists (
    select 1 from public.course_lessons l
    where l.course_id = course_ratings.course_id and l.status = 'published'
      and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = (select auth.uid()) and lp.completed_at is not null)
  )
);

create policy "Completed students update own course ratings"
on public.course_ratings for update to authenticated
using (
  student_id = (select auth.uid())
  and exists (select 1 from public.course_enrollments e where e.course_id = course_ratings.course_id and e.student_id = (select auth.uid()))
  and exists (select 1 from public.course_lessons l where l.course_id = course_ratings.course_id and l.status = 'published')
  and not exists (
    select 1 from public.course_lessons l
    where l.course_id = course_ratings.course_id and l.status = 'published'
      and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = (select auth.uid()) and lp.completed_at is not null)
  )
)
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
  and exists (select 1 from public.course_enrollments e where e.course_id = course_ratings.course_id and e.student_id = (select auth.uid()))
  and exists (select 1 from public.course_lessons l where l.course_id = course_ratings.course_id and l.status = 'published')
  and not exists (
    select 1 from public.course_lessons l
    where l.course_id = course_ratings.course_id and l.status = 'published'
      and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = (select auth.uid()) and lp.completed_at is not null)
  )
);

create policy "Completed students create own course reactions"
on public.course_reactions for insert to authenticated
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
  and exists (select 1 from public.course_enrollments e where e.course_id = course_reactions.course_id and e.student_id = (select auth.uid()))
  and exists (select 1 from public.course_lessons l where l.course_id = course_reactions.course_id and l.status = 'published')
  and not exists (
    select 1 from public.course_lessons l
    where l.course_id = course_reactions.course_id and l.status = 'published'
      and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = (select auth.uid()) and lp.completed_at is not null)
  )
);

create policy "Completed students update own course reactions"
on public.course_reactions for update to authenticated
using (
  student_id = (select auth.uid())
  and exists (select 1 from public.course_enrollments e where e.course_id = course_reactions.course_id and e.student_id = (select auth.uid()))
  and exists (select 1 from public.course_lessons l where l.course_id = course_reactions.course_id and l.status = 'published')
  and not exists (
    select 1 from public.course_lessons l
    where l.course_id = course_reactions.course_id and l.status = 'published'
      and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = (select auth.uid()) and lp.completed_at is not null)
  )
)
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
  and exists (select 1 from public.course_enrollments e where e.course_id = course_reactions.course_id and e.student_id = (select auth.uid()))
  and exists (select 1 from public.course_lessons l where l.course_id = course_reactions.course_id and l.status = 'published')
  and not exists (
    select 1 from public.course_lessons l
    where l.course_id = course_reactions.course_id and l.status = 'published'
      and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = (select auth.uid()) and lp.completed_at is not null)
  )
);
