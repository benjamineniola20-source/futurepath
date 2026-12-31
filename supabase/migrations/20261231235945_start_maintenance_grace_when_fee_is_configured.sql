create or replace function public.start_teacher_maintenance_grace_for_existing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
 if new.enabled and coalesce(new.monthly_fee_ngn,0)>0
    and (old.enabled is distinct from true or coalesce(old.monthly_fee_ngn,0)<=0) then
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

create or replace function public.start_teacher_maintenance_grace_on_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_enabled boolean;
 v_monthly_fee numeric;
 v_grace_days integer;
begin
 if tg_op='INSERT' then
   if new.application_status<>'approved' then return new; end if;
 elsif old.application_status='approved' or new.application_status<>'approved' then
   return new;
 end if;
 select enabled,monthly_fee_ngn,grace_period_days into v_enabled,v_monthly_fee,v_grace_days
 from public.teacher_maintenance_settings where id=1;
 if coalesce(v_enabled,false) and coalesce(v_monthly_fee,0)>0 then
   insert into public.teacher_maintenance_subscriptions(teacher_id,status,grace_period_end,updated_at)
   values(new.user_id,'not_started',pg_catalog.now()+pg_catalog.make_interval(days=>coalesce(v_grace_days,7)),pg_catalog.now())
   on conflict (teacher_id) do nothing;
 end if;
 return new;
end;
$$;
