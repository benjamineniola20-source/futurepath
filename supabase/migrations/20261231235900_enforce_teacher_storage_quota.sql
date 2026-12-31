-- Configurable teacher-owned storage quota (default 100 MiB per approved teacher).
alter table public.teacher_maintenance_settings
 add column if not exists storage_limit_mb integer not null default 100
 check(storage_limit_mb between 10 and 2048);

create or replace function public.teacher_storage_quota_allows(
 p_user_id uuid,
 p_bucket_id text,
 p_object_name text,
 p_new_size bigint
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_limit_mb integer;
 v_used_bytes bigint;
 v_new_bytes bigint := greatest(coalesce(p_new_size,0),0);
begin
 if p_user_id is null or p_bucket_id is null or p_object_name is null then
   return false;
 end if;
 if p_user_id <> (select auth.uid()) and not public.is_platform_admin() then
   return false;
 end if;
 if p_user_id <> (select auth.uid()) and public.is_platform_admin() then
   return true;
 end if;
 if not public.is_approved_teacher() then
   return false;
 end if;
 select storage_limit_mb into v_limit_mb
 from public.teacher_maintenance_settings where id=1;
 if v_limit_mb is null then v_limit_mb := 100; end if;
 select coalesce(sum(
   case when o.metadata->>'size' ~ '^[0-9]+$'
        then (o.metadata->>'size')::bigint else 0 end
 ),0)::bigint
 into v_used_bytes
 from storage.objects o
 where (
   (o.bucket_id in ('learning-artifacts','teacher-flyers')
     and (storage.foldername(o.name))[1]=p_user_id::text)
   or
   (o.bucket_id='scholarstep-course-files'
     and (storage.foldername(o.name))[1] in ('courses','materials','assignments')
     and exists(
       select 1 from public.courses c
       where c.teacher_id=p_user_id
         and (storage.foldername(o.name))[2]=c.id::text
     ))
 )
 and not (o.bucket_id=p_bucket_id and o.name=p_object_name);
 return v_used_bytes + v_new_bytes <= (v_limit_mb::bigint * 1048576);
end;
$$;
revoke all on function public.teacher_storage_quota_allows(uuid,text,text,bigint) from public,anon;
grant execute on function public.teacher_storage_quota_allows(uuid,text,text,bigint) to authenticated;

-- Enforce the combined teacher quota at the storage boundary, not only in UI.
drop policy if exists "Creators upload artifact files" on storage.objects;
create policy "Creators upload artifact files" on storage.objects for insert to authenticated
 with check (
   bucket_id='learning-artifacts'
   and (storage.foldername(name))[1]=(select auth.uid())::text
   and public.is_approved_teacher()
   and public.teacher_storage_quota_allows((select auth.uid()),bucket_id,name,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end)
 );

drop policy if exists "Approved teachers upload own public flyer" on storage.objects;
create policy "Approved teachers upload own public flyer" on storage.objects for insert to authenticated
 with check (
   bucket_id='teacher-flyers'
   and (storage.foldername(name))[1]=(select auth.uid())::text
   and public.is_approved_teacher()
   and public.teacher_storage_quota_allows((select auth.uid()),bucket_id,name,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end)
 );

drop policy if exists "Approved teachers update own public flyer" on storage.objects;
create policy "Approved teachers update own public flyer" on storage.objects for update to authenticated
 using (
   bucket_id='teacher-flyers'
   and (storage.foldername(name))[1]=(select auth.uid())::text
   and public.is_approved_teacher()
 )
 with check (
   bucket_id='teacher-flyers'
   and (storage.foldername(name))[1]=(select auth.uid())::text
   and public.is_approved_teacher()
   and public.teacher_storage_quota_allows((select auth.uid()),bucket_id,name,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end)
 );

drop policy if exists "ScholarStep teachers upload course lesson files" on storage.objects;
create policy "ScholarStep teachers upload course lesson files" on storage.objects for insert to authenticated
 with check (
   bucket_id='scholarstep-course-files'
   and (storage.foldername(name))[1]='courses'
   and exists(select 1 from public.courses c join public.course_lessons l on l.course_id=c.id
     where c.id::text=(storage.foldername(name))[2]
       and l.id::text=(storage.foldername(name))[3]
       and c.teacher_id=(select auth.uid())
       and public.is_approved_teacher()
       and public.teacher_storage_quota_allows((select auth.uid()),bucket_id,name,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end))
 );

drop policy if exists "ScholarStep teachers upload course materials files" on storage.objects;
create policy "ScholarStep teachers upload course materials files" on storage.objects for insert to authenticated
 with check (
   bucket_id='scholarstep-course-files'
   and (storage.foldername(name))[1]='materials'
   and exists(select 1 from public.courses c
     where c.id::text=(storage.foldername(name))[2]
       and c.teacher_id=(select auth.uid())
       and public.is_approved_teacher()
       and public.teacher_storage_quota_allows((select auth.uid()),bucket_id,name,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end))
 );

drop policy if exists "ScholarStep teachers upload assignment attachments" on storage.objects;
create policy "ScholarStep teachers upload assignment attachments" on storage.objects for insert to authenticated
 with check (
   bucket_id='scholarstep-course-files'
   and (storage.foldername(name))[1]='assignments'
   and exists(select 1 from public.courses c join public.course_assignments a on a.course_id=c.id
     where c.id::text=(storage.foldername(name))[2]
       and a.id::text=(storage.foldername(name))[3]
       and c.teacher_id=(select auth.uid())
       and public.is_approved_teacher()
       and public.teacher_storage_quota_allows((select auth.uid()),bucket_id,name,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end))
 );
