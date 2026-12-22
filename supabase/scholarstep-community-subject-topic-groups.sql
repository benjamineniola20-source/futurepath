-- ScholarStep: organize student questions by subject and topic.
-- Existing posts remain available as general discussions; new study questions select a subject.
begin;
alter table public.community_posts
  add column if not exists subject_id text,
  add column if not exists topic_id text;
create index if not exists community_posts_subject_created_idx
  on public.community_posts(subject_id, created_at desc);
create index if not exists community_posts_topic_created_idx
  on public.community_posts(topic_id, created_at desc)
  where topic_id is not null;
commit;
