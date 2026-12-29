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
