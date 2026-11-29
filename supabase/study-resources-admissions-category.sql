-- Add a dedicated category for JAMB Direct Entry and admissions guidance.
alter table public.study_resources
  drop constraint if exists study_resources_category_check;

alter table public.study_resources
  add constraint study_resources_category_check
  check (category = any (array[
    'PDF',
    'Video lesson',
    'Syllabus',
    'Novel',
    'Brochure',
    'Admissions guide',
    'Other'
  ]::text[]));
