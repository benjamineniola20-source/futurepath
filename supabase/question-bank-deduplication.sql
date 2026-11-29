-- Prevent duplicate questions in the same subject and exam/year bucket.
-- Repeated source questions from different exam years remain valid separate records.
create unique index if not exists questions_subject_type_year_text_uidx
on public.questions (
  subject_id,
  exam_type,
  coalesce(exam_year, 0),
  md5(lower(btrim(question_text)))
);
