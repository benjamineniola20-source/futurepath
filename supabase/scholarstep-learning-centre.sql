-- ScholarStep learning-centre foundation
-- Adds teacher applications, teacher-managed courses, lessons, enrolments and progress.
-- Run in Supabase SQL Editor after the existing FuturePath schema.
-- Student signup remains the default. No public role self-promotion is allowed.

begin;

create table if not exists public.teacher_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  bio text not null default '',
  expertise text[] not null default '{}',
  application_status text not null default 'pending'
    check (application_status in ('pending', 'approved', 'rejected', 'suspended')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep teacher application fields aligned with the teacher application form.
alter table public.teacher_profiles
  add column if not exists phone text not null default '',
  add column if not exists teaching_area text not null default '',
  add column if not exists qualification text not null default '';

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete restrict,
  title text not null,
  slug text not null,
  short_description text not null default '',
  description text not null default '',
  category text not null default 'General',
  subject_id uuid,
  level text not null default 'All levels',
  thumbnail_path text,
  price_ngn integer not null default 0 check (price_ngn >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  estimated_minutes integer not null default 0 check (estimated_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, slug)
);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  summary text not null default '',
  content text not null default '',
  video_url text,
  attachment_path text,
  sort_order integer not null default 0,
  is_preview boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  estimated_minutes integer not null default 0 check (estimated_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (course_id, student_id)
);

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  completed_at timestamptz,
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  updated_at timestamptz not null default now(),
  unique (lesson_id, student_id)
);

create index if not exists courses_status_created_idx on public.courses(status, created_at desc);
create index if not exists courses_teacher_idx on public.courses(teacher_id);
create index if not exists course_lessons_course_order_idx on public.course_lessons(course_id, sort_order);
create index if not exists course_enrollments_student_idx on public.course_enrollments(student_id, enrolled_at desc);
create index if not exists lesson_progress_student_idx on public.lesson_progress(student_id);

alter table public.teacher_profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.lesson_progress enable row level security;

revoke all on public.teacher_profiles, public.courses, public.course_lessons,
  public.course_enrollments, public.lesson_progress from anon;
grant select, insert, update, delete on public.teacher_profiles, public.courses,
  public.course_lessons, public.course_enrollments, public.lesson_progress to authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create or replace function public.is_approved_teacher()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.teacher_profiles tp
    where tp.user_id = (select auth.uid())
      and tp.application_status = 'approved'
  );
$$;

revoke all on function public.is_platform_admin() from public;
revoke all on function public.is_approved_teacher() from public;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_approved_teacher() to authenticated;

drop policy if exists "Teacher reads own application or admin reads all" on public.teacher_profiles;
create policy "Teacher reads own application or admin reads all"
on public.teacher_profiles for select to authenticated
using (user_id = (select auth.uid()) or public.is_platform_admin());

drop policy if exists "Student submits teacher application" on public.teacher_profiles;
create policy "Student submits teacher application"
on public.teacher_profiles for insert to authenticated
with check (user_id = (select auth.uid()) and application_status = 'pending' and reviewed_by is null and reviewed_at is null);

drop policy if exists "Teacher edits own pending profile" on public.teacher_profiles;
create policy "Teacher edits own pending profile"
on public.teacher_profiles for update to authenticated
using (user_id = (select auth.uid()) and application_status = 'pending')
with check (user_id = (select auth.uid()) and application_status = 'pending' and reviewed_by is null and reviewed_at is null);

drop policy if exists "Admin manages teacher applications" on public.teacher_profiles;
create policy "Admin manages teacher applications"
on public.teacher_profiles for all to authenticated
using (public.is_platform_admin())
with check (public.is_platform_admin());

drop policy if exists "Published courses are visible" on public.courses;
create policy "Published courses are visible"
on public.courses for select to authenticated
using (status = 'published' or teacher_id = (select auth.uid()) or public.is_platform_admin());

drop policy if exists "Approved teachers create courses" on public.courses;
create policy "Approved teachers create courses"
on public.courses for insert to authenticated
with check (teacher_id = (select auth.uid()) and public.is_approved_teacher());

drop policy if exists "Teachers update own courses" on public.courses;
create policy "Teachers update own courses"
on public.courses for update to authenticated
using ((teacher_id = (select auth.uid()) and public.is_approved_teacher()) or public.is_platform_admin())
with check ((teacher_id = (select auth.uid()) and public.is_approved_teacher()) or public.is_platform_admin());

drop policy if exists "Teachers delete own draft courses" on public.courses;
create policy "Teachers delete own draft courses"
on public.courses for delete to authenticated
using ((teacher_id = (select auth.uid()) and status = 'draft' and public.is_approved_teacher()) or public.is_platform_admin());

drop policy if exists "Published lessons or course owners can read" on public.course_lessons;
create policy "Published lessons or course owners can read"
on public.course_lessons for select to authenticated
using (
  status = 'published'
  and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published' and c.price_ngn = 0)
  or exists (select 1 from public.courses c where c.id = course_id and (c.teacher_id = (select auth.uid()) or public.is_platform_admin()))
);

drop policy if exists "Course owners manage lessons" on public.course_lessons;
create policy "Course owners manage lessons"
on public.course_lessons for all to authenticated
using (
  exists (select 1 from public.courses c where c.id = course_id and
    ((c.teacher_id = (select auth.uid()) and public.is_approved_teacher()) or public.is_platform_admin()))
)
with check (
  exists (select 1 from public.courses c where c.id = course_id and
    ((c.teacher_id = (select auth.uid()) and public.is_approved_teacher()) or public.is_platform_admin()))
);

drop policy if exists "Students see own enrolments and teachers see course enrolments" on public.course_enrollments;
create policy "Students see own enrolments and teachers see course enrolments"
on public.course_enrollments for select to authenticated
using (
  student_id = (select auth.uid())
  or public.is_platform_admin()
  or exists (select 1 from public.courses c where c.id = course_id and c.teacher_id = (select auth.uid()))
);

drop policy if exists "Students enrol themselves in published courses" on public.course_enrollments;
create policy "Students enrol themselves in published courses"
on public.course_enrollments for insert to authenticated
with check (
  student_id = (select auth.uid())
  and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published')
);

drop policy if exists "Students leave own enrolment" on public.course_enrollments;
create policy "Students leave own enrolment"
on public.course_enrollments for delete to authenticated
using (student_id = (select auth.uid()));

drop policy if exists "Students read own lesson progress" on public.lesson_progress;
create policy "Students read own lesson progress"
on public.lesson_progress for select to authenticated
using (
  student_id = (select auth.uid())
  or public.is_platform_admin()
  or exists (
    select 1 from public.course_lessons l
    join public.courses c on c.id = l.course_id
    where l.id = lesson_id and c.teacher_id = (select auth.uid())
  )
);

drop policy if exists "Enrolled students save own lesson progress" on public.lesson_progress;
create policy "Enrolled students save own lesson progress"
on public.lesson_progress for insert to authenticated
with check (
  student_id = (select auth.uid())
  and exists (
    select 1 from public.course_lessons l
    join public.course_enrollments e on e.course_id = l.course_id
    where l.id = lesson_id and e.student_id = (select auth.uid())
  )
);

drop policy if exists "Students update own lesson progress" on public.lesson_progress;
create policy "Students update own lesson progress"
on public.lesson_progress for update to authenticated
using (student_id = (select auth.uid()))
with check (student_id = (select auth.uid()));

commit;

-- Teacher question contributions with administrator approval.
begin;

create table if not exists public.teacher_question_submissions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  topic_id uuid references public.topics(id) on delete set null,
  question_text text not null check (length(trim(question_text)) >= 8),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_option smallint not null check (correct_option between 0 and 3),
  explanation text not null default '',
  exam_type text not null check (exam_type in ('UTME','POST_UTME','PRACTICE')),
  exam_year integer,
  source_label text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_feedback text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  approved_question_id uuid references public.questions(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists teacher_question_submissions_status_created_idx
  on public.teacher_question_submissions(status, created_at desc);
create index if not exists teacher_question_submissions_teacher_idx
  on public.teacher_question_submissions(teacher_id, created_at desc);

alter table public.teacher_question_submissions enable row level security;
revoke all on public.teacher_question_submissions from anon;
grant select, insert on public.teacher_question_submissions to authenticated;

drop policy if exists "Teachers submit own questions" on public.teacher_question_submissions;
create policy "Teachers submit own questions"
on public.teacher_question_submissions for insert to authenticated
with check (
  teacher_id = (select auth.uid())
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and public.is_approved_teacher()
);

drop policy if exists "Teachers read own question submissions or admin reads all" on public.teacher_question_submissions;
create policy "Teachers read own question submissions or admin reads all"
on public.teacher_question_submissions for select to authenticated
using (teacher_id = (select auth.uid()) or public.is_platform_admin());

create or replace function public.review_teacher_question_submission(
  p_submission_id uuid,
  p_approve boolean,
  p_feedback text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_submission public.teacher_question_submissions%rowtype;
  v_question_id uuid;
begin
  if v_admin is null or not public.is_platform_admin() then
    raise exception 'Administrator access required';
  end if;

  select * into v_submission
  from public.teacher_question_submissions
  where id = p_submission_id
  for update;

  if not found then raise exception 'Question submission not found'; end if;
  if v_submission.status <> 'pending' then raise exception 'This submission has already been reviewed'; end if;

  if p_approve then
    insert into public.questions(
      subject_id, topic_id, question_text, options, correct_option, explanation,
      exam_type, exam_year, source_label, published, created_by
    ) values (
      v_submission.subject_id, v_submission.topic_id, v_submission.question_text,
      v_submission.options, v_submission.correct_option, v_submission.explanation,
      v_submission.exam_type, v_submission.exam_year,
      coalesce(nullif(v_submission.source_label, ''), 'Teacher contribution · reviewed'),
      true, v_admin
    ) returning id into v_question_id;
  end if;

  update public.teacher_question_submissions
  set status = case when p_approve then 'approved' else 'rejected' end,
      review_feedback = nullif(trim(coalesce(p_feedback, '')), ''),
      reviewed_by = v_admin,
      reviewed_at = now(),
      approved_question_id = v_question_id
  where id = p_submission_id;

  return jsonb_build_object(
    'submission_id', p_submission_id,
    'status', case when p_approve then 'approved' else 'rejected' end,
    'question_id', v_question_id
  );
end;
$$;

revoke all on function public.review_teacher_question_submission(uuid, boolean, text) from public, anon;
grant execute on function public.review_teacher_question_submission(uuid, boolean, text) to authenticated;

commit;
