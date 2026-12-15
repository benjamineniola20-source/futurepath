-- Student profile fields for intended university and course.
-- Applied to the connected Supabase project.
alter table public.profiles
  add column if not exists target_university text not null default '',
  add column if not exists target_course text not null default '';

alter table public.profiles
  drop constraint if exists profiles_target_university_length;
alter table public.profiles
  add constraint profiles_target_university_length
  check (char_length(target_university) <= 120);

alter table public.profiles
  drop constraint if exists profiles_target_course_length;
alter table public.profiles
  add constraint profiles_target_course_length
  check (char_length(target_course) <= 120);

-- Existing profile-own-update RLS policy limits edits to the signed-in user's row.

-- The student profile form updates the authenticated user's existing profile row.
-- Keep row-level security policies in place; grant only the table operation required.
grant update on table public.profiles to authenticated;
