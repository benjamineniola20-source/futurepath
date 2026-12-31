alter table public.teacher_announcements
  add column if not exists live_url text;

alter table public.teacher_announcements
  drop constraint if exists teacher_announcements_live_url_https_check;

alter table public.teacher_announcements
  add constraint teacher_announcements_live_url_https_check
  check (live_url is null or live_url ~* '^https?://');
