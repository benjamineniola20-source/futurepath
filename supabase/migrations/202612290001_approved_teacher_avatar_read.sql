-- Allow authenticated users to view only approved teachers' profile photos.
-- Student and non-approved teacher avatars remain private to their owners.
create policy "Approved teacher avatars are readable by signed-in users"
on storage.objects for select
to authenticated
using (
  bucket_id = 'profile-avatars'
  and exists (
    select 1
    from public.teacher_profiles tp
    where tp.user_id::text = (storage.foldername(name))[1]
      and tp.application_status = 'approved'
  )
);

-- Return only approved teachers' avatar paths to authenticated users.
-- The profiles table itself remains private under its existing RLS policy.
create or replace function public.get_approved_teacher_avatar_paths(p_teacher_ids uuid[])
returns table(user_id uuid, avatar_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select tp.user_id, p.avatar_path
  from public.teacher_profiles tp
  join public.profiles p on p.id = tp.user_id
  where auth.uid() is not null
    and tp.application_status = 'approved'
    and tp.user_id = any(coalesce(p_teacher_ids, '{}'::uuid[]))
    and p.avatar_path is not null
    and btrim(p.avatar_path) <> '';
$$;

revoke all on function public.get_approved_teacher_avatar_paths(uuid[]) from public, anon;
grant execute on function public.get_approved_teacher_avatar_paths(uuid[]) to authenticated;
