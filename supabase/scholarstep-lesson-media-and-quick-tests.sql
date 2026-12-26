-- Lesson-specific quick tests and audio lesson resources for ScholarStep.
-- Safe to run on an existing project; all changes are additive.

alter table public.course_quizzes
  add column if not exists lesson_id uuid references public.course_lessons(id) on delete set null;

create index if not exists course_quizzes_lesson_idx
  on public.course_quizzes(lesson_id) where lesson_id is not null;

update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct mime)
  from unnest(
    coalesce(allowed_mime_types, '{}'::text[]) ||
    array['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/webm']
  ) as mime
)
where id = 'scholarstep-course-files';
