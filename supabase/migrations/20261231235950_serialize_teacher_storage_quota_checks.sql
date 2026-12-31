-- Serialize quota checks per teacher so simultaneous uploads cannot race past the limit.
-- Start a configurable onboarding grace period when maintenance is enabled.
-- Once the grace period expires, new teacher uploads pause; existing content remains readable.
create or replace function public.start_teacher_maintenance_grace_for_existing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
 if new.enabled and old.enabled is distinct from true then
   insert into public.teacher_maintenance_subscriptions(teacher_id,status,grace_period_end,updated_at)
   select tp.user_id,'not_started',pg_catalog.now()+pg_catalog.make_interval(days=>new.grace_period_days),pg_catalog.now()
   from public.teacher_profiles tp
   where tp.application_status='approved'
   on conflict (teacher_id) do update
   set grace_period_end=case
         when public.teacher_maintenance_subscriptions.status='not_started'
           then excluded.grace_period_end
         else public.teacher_maintenance_subscriptions.grace_period_end
       end,
       updated_at=pg_catalog.now();
 end if;
 return new;
end;
$$;
drop trigger if exists teacher_maintenance_start_grace_on_enable on public.teacher_maintenance_settings;
create trigger teacher_maintenance_start_grace_on_enable
after update of enabled on public.teacher_maintenance_settings
for each row execute function public.start_teacher_maintenance_grace_for_existing();

create or replace function public.start_teacher_maintenance_grace_on_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_enabled boolean;
 v_grace_days integer;
begin
 if tg_op='INSERT' then
   if new.application_status<>'approved' then return new; end if;
 elsif old.application_status='approved' or new.application_status<>'approved' then
   return new;
 end if;
 select enabled,grace_period_days into v_enabled,v_grace_days
 from public.teacher_maintenance_settings where id=1;
 if coalesce(v_enabled,false) then
   insert into public.teacher_maintenance_subscriptions(teacher_id,status,grace_period_end,updated_at)
   values(new.user_id,'not_started',pg_catalog.now()+pg_catalog.make_interval(days=>coalesce(v_grace_days,7)),pg_catalog.now())
   on conflict (teacher_id) do nothing;
 end if;
 return new;
end;
$$;
drop trigger if exists teacher_maintenance_start_grace_on_teacher_approval on public.teacher_profiles;
create trigger teacher_maintenance_start_grace_on_teacher_approval
after insert or update of application_status on public.teacher_profiles
for each row execute function public.start_teacher_maintenance_grace_on_approval();

-- Enforce maintenance renewal only for new uploads. Existing teacher content and reads stay available.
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
 v_maintenance_enabled boolean := false;
 v_monthly_fee numeric := 0;
 v_grace_days integer := 7;
 v_subscription_status text;
 v_period_end timestamptz;
 v_initial_grace_end timestamptz;
begin
 if p_user_id is null or p_bucket_id is null or p_object_name is null then return false; end if;
 if p_user_id <> (select auth.uid()) and not public.is_platform_admin() then return false; end if;
 if p_user_id <> (select auth.uid()) and public.is_platform_admin() then return true; end if;
 if not public.is_approved_teacher() then return false; end if;

 select enabled,monthly_fee_ngn,grace_period_days,storage_limit_mb
 into v_maintenance_enabled,v_monthly_fee,v_grace_days,v_limit_mb
 from public.teacher_maintenance_settings where id=1;
 if v_limit_mb is null then v_limit_mb:=100; end if;

 if coalesce(v_maintenance_enabled,false) and coalesce(v_monthly_fee,0)>0 then
   select status,current_period_end,grace_period_end
   into v_subscription_status,v_period_end,v_initial_grace_end
   from public.teacher_maintenance_subscriptions where teacher_id=p_user_id;
   if not found then return false; end if;
   if v_subscription_status<>'waived' then
     if v_period_end is not null then
       if pg_catalog.now()>v_period_end+pg_catalog.make_interval(days=>coalesce(v_grace_days,7)) then
         return false;
       end if;
     elsif v_initial_grace_end is null or pg_catalog.now()>v_initial_grace_end then
       return false;
     end if;
   end if;
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));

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
 return v_used_bytes+v_new_bytes <= (v_limit_mb::bigint*1048576);
end;
$$;
revoke all on function public.teacher_storage_quota_allows(uuid,text,text,bigint) from public,anon;
grant execute on function public.teacher_storage_quota_allows(uuid,text,text,bigint) to authenticated;
