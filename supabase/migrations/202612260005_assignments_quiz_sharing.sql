-- Temporary sharing metadata for teacher-created assignments and quizzes.
-- Academic records and student submissions are retained after links expire.
alter table public.course_assignments
  add column if not exists topic text not null default '',
  add column if not exists access_code text,
  add column if not exists share_token text unique,
  add column if not exists share_expires_at timestamptz;

alter table public.course_quizzes
  add column if not exists topic text not null default '',
  add column if not exists access_code text,
  add column if not exists share_token text unique,
  add column if not exists share_expires_at timestamptz;

create index if not exists course_assignments_share_token_idx
  on public.course_assignments (share_token) where share_token is not null;
create index if not exists course_quizzes_share_token_idx
  on public.course_quizzes (share_token) where share_token is not null;

comment on column public.course_assignments.share_expires_at is
  'Expiry of the optional external share link; does not delete assignment or submissions.';
comment on column public.course_quizzes.share_expires_at is
  'Expiry of the optional external share link; does not delete quiz, questions or attempts.';
