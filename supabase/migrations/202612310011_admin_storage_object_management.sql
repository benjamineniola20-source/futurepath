drop policy if exists "Platform admins manage all storage objects" on storage.objects;
create policy "Platform admins manage all storage objects"
on storage.objects
for all
to authenticated
using (is_platform_admin())
with check (is_platform_admin());
