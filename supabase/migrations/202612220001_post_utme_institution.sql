-- Institution-specific Post-UTME question tagging.
alter table public.questions
  add column if not exists institution_name text;

create index if not exists questions_post_utme_institution_subject_idx
  on public.questions (institution_name, subject_id)
  where exam_type = 'POST_UTME';

comment on column public.questions.institution_name is
  'Required for institution-specific Post-UTME questions; null for UTME and general practice.';
