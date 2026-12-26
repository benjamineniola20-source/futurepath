-- Restrict course-access management RPCs to signed-in users.
revoke all on function public.teacher_grant_course_access(uuid, text) from public, anon, authenticated;
grant execute on function public.teacher_grant_course_access(uuid, text) to authenticated;
revoke all on function public.teacher_revoke_course_access(uuid, text) from public, anon, authenticated;
grant execute on function public.teacher_revoke_course_access(uuid, text) to authenticated;
