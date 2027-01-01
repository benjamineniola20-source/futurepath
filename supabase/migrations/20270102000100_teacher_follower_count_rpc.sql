create or replace function public.get_teacher_follower_count(p_teacher_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::bigint
  from public.teacher_follows tf
  join public.teacher_profiles tp on tp.user_id = tf.teacher_id
  where tf.teacher_id = p_teacher_id
    and tp.application_status = 'approved'
    and (select auth.uid()) is not null;
$$;

revoke all on function public.get_teacher_follower_count(uuid) from public;
revoke all on function public.get_teacher_follower_count(uuid) from anon;
grant execute on function public.get_teacher_follower_count(uuid) to authenticated;
