-- Only approved teachers can upload, replace or delete public teacher flyers.
drop policy if exists "Teachers upload own public flyer" on storage.objects;
create policy "Approved teachers upload own public flyer"
on storage.objects for insert to authenticated
with check (bucket_id='teacher-flyers'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and public.is_approved_teacher());

drop policy if exists "Teachers update own public flyer" on storage.objects;
create policy "Approved teachers update own public flyer"
on storage.objects for update to authenticated
using (bucket_id='teacher-flyers'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and public.is_approved_teacher())
with check (bucket_id='teacher-flyers'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and public.is_approved_teacher());

drop policy if exists "Teachers delete own public flyer" on storage.objects;
create policy "Approved teachers delete own public flyer"
on storage.objects for delete to authenticated
using (bucket_id='teacher-flyers'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and public.is_approved_teacher());
