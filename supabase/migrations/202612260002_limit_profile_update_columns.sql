-- Remove table-wide UPDATE and grant only the profile fields users may edit.
begin;
revoke update on table public.profiles from authenticated;
grant update (full_name, phone, education_level, class_level, learning_goals, subjects_of_interest, student_stream, target_university, target_course, avatar_path)
  on table public.profiles to authenticated;
commit;
