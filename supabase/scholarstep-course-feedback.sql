-- ScholarStep lesson likes, lesson comments and verified tutor reviews.
begin;
create table if not exists public.course_lesson_likes (
 id uuid primary key default gen_random_uuid(),
 lesson_id uuid not null references public.course_lessons(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(lesson_id,user_id)
);
alter table public.course_lesson_likes enable row level security;
grant select,insert,delete on public.course_lesson_likes to authenticated;
drop policy if exists "Course members read lesson likes" on public.course_lesson_likes;
create policy "Course members read lesson likes" on public.course_lesson_likes for select to authenticated using (
 exists(select 1 from public.course_lessons l join public.courses c on c.id=l.course_id where l.id=lesson_id and (c.teacher_id=(select auth.uid()) or exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.student_id=(select auth.uid()))))
);
drop policy if exists "Enrolled students like lessons" on public.course_lesson_likes;
create policy "Enrolled students like lessons" on public.course_lesson_likes for insert to authenticated with check (
 user_id=(select auth.uid()) and exists(select 1 from public.course_lessons l join public.course_enrollments e on e.course_id=l.course_id where l.id=lesson_id and e.student_id=(select auth.uid()))
);
drop policy if exists "Students remove own lesson likes" on public.course_lesson_likes;
create policy "Students remove own lesson likes" on public.course_lesson_likes for delete to authenticated using(user_id=(select auth.uid()));

create table if not exists public.course_lesson_comments (
 id uuid primary key default gen_random_uuid(),
 lesson_id uuid not null references public.course_lessons(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 body text not null check(length(trim(body)) between 2 and 1200),
 visible boolean not null default true,
 created_at timestamptz not null default now()
);
create index if not exists course_lesson_comments_lesson_created_idx on public.course_lesson_comments(lesson_id,created_at);
alter table public.course_lesson_comments enable row level security;
grant select,insert on public.course_lesson_comments to authenticated;
drop policy if exists "Course members read visible lesson comments" on public.course_lesson_comments;
create policy "Course members read visible lesson comments" on public.course_lesson_comments for select to authenticated using (
 visible and exists(select 1 from public.course_lessons l join public.courses c on c.id=l.course_id where l.id=lesson_id and (c.teacher_id=(select auth.uid()) or exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.student_id=(select auth.uid()))))
);
drop policy if exists "Course members comment on lessons" on public.course_lesson_comments;
create policy "Course members comment on lessons" on public.course_lesson_comments for insert to authenticated with check (
 user_id=(select auth.uid()) and exists(select 1 from public.course_lessons l join public.courses c on c.id=l.course_id where l.id=lesson_id and (c.teacher_id=(select auth.uid()) or exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.student_id=(select auth.uid()))))
);

create table if not exists public.course_tutor_reviews (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 teacher_id uuid not null references auth.users(id) on delete cascade,
 student_id uuid not null references auth.users(id) on delete cascade,
 rating integer not null check(rating between 1 and 5),
 review text not null default '' check(length(review)<=800),
 created_at timestamptz not null default now(),
 unique(course_id,student_id),
 check(teacher_id<>student_id)
);
create index if not exists course_tutor_reviews_teacher_created_idx on public.course_tutor_reviews(teacher_id,created_at desc);
alter table public.course_tutor_reviews enable row level security;
grant select,insert,update on public.course_tutor_reviews to authenticated;
drop policy if exists "Authenticated users read tutor reviews" on public.course_tutor_reviews;
create policy "Authenticated users read tutor reviews" on public.course_tutor_reviews for select to authenticated using(true);
drop policy if exists "Enrolled students review course tutors" on public.course_tutor_reviews;
create policy "Enrolled students review course tutors" on public.course_tutor_reviews for insert to authenticated with check (
 student_id=(select auth.uid()) and exists(select 1 from public.courses c join public.course_enrollments e on e.course_id=c.id where c.id=course_tutor_reviews.course_id and c.teacher_id=course_tutor_reviews.teacher_id and e.student_id=(select auth.uid()))
);
drop policy if exists "Students update own course tutor review" on public.course_tutor_reviews;
create policy "Students update own course tutor review" on public.course_tutor_reviews for update to authenticated using (
 student_id=(select auth.uid()) and exists(select 1 from public.course_enrollments e where e.course_id=course_tutor_reviews.course_id and e.student_id=(select auth.uid()))
) with check (
 student_id=(select auth.uid()) and exists(select 1 from public.courses c join public.course_enrollments e on e.course_id=c.id where c.id=course_id and c.teacher_id=teacher_id and e.student_id=(select auth.uid()))
);
commit;
