-- Admin-only per-teacher storage monitoring. This is observational only:
-- it does not delete teacher files or suspend access.
create or replace function public.admin_teacher_storage_usage()
returns table(teacher_id uuid, teacher_name text, file_count bigint, storage_bytes bigint)
language plpgsql
security definer
set search_path = ''
as $$
begin
 if not public.is_platform_admin() then
   raise exception 'Only platform administrators can view teacher storage usage' using errcode='42501';
 end if;
 return query
 select tp.user_id,
        pg_catalog.coalesce(p.full_name,tp.display_name,'Teacher')::text,
        usage.file_count,
        usage.storage_bytes
 from public.teacher_profiles tp
 left join public.profiles p on p.id=tp.user_id
 cross join lateral (
   select pg_catalog.count(*)::bigint as file_count,
          pg_catalog.coalesce(pg_catalog.sum(
            case when o.metadata->>'size' ~ '^[0-9]+$'
                 then (o.metadata->>'size')::bigint else 0 end
          ),0)::bigint as storage_bytes
   from storage.objects o
   where
     (o.bucket_id in ('learning-artifacts','teacher-flyers')
       and (storage.foldername(o.name))[1]=tp.user_id::text)
     or
     (o.bucket_id='scholarstep-course-files'
       and exists(
         select 1 from public.courses c
         where c.teacher_id=tp.user_id
           and (storage.foldername(o.name))[1] in ('courses','materials','assignments')
           and (storage.foldername(o.name))[2]=c.id::text
       ))
 ) usage
 where tp.application_status='approved'
 order by usage.storage_bytes desc, tp.display_name;
end;
$$;
revoke all on function public.admin_teacher_storage_usage() from public,anon;
grant execute on function public.admin_teacher_storage_usage() to authenticated;
