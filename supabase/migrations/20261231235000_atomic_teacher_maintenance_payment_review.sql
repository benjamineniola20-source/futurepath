-- Make teacher maintenance review atomic: payment decision and period renewal
-- are committed together, and only platform admins may execute the RPC.
create or replace function public.review_teacher_maintenance_payment(
 p_payment_id uuid,
 p_decision text,
 p_admin_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_payment public.teacher_maintenance_payments%rowtype;
 v_existing public.teacher_maintenance_subscriptions%rowtype;
 v_now timestamptz := pg_catalog.now();
 v_base timestamptz;
 v_end timestamptz;
begin
 if not public.is_platform_admin() then
   raise exception 'Only platform administrators can review maintenance payments' using errcode='42501';
 end if;
 if p_decision not in ('approved','rejected') then
   raise exception 'Decision must be approved or rejected' using errcode='22023';
 end if;
 select * into v_payment
 from public.teacher_maintenance_payments
 where id=p_payment_id
 for update;
 if not found then raise exception 'Payment submission not found' using errcode='P0002'; end if;
 if v_payment.status <> 'pending' then
   raise exception 'This payment has already been reviewed' using errcode='55000';
 end if;
 if p_decision='approved' then
   select * into v_existing
   from public.teacher_maintenance_subscriptions
   where teacher_id=v_payment.teacher_id
   for update;
   v_base := case
     when v_existing.current_period_end is not null and v_existing.current_period_end > v_now
       then v_existing.current_period_end
     else v_now
   end;
   v_end := v_base + interval '1 month';
   insert into public.teacher_maintenance_subscriptions(
     teacher_id,status,current_period_start,current_period_end,grace_period_end,last_payment_at,updated_by,updated_at
   ) values (
     v_payment.teacher_id,'active',
     case when v_existing.current_period_start is not null and v_existing.current_period_end > v_now
       then v_existing.current_period_start else v_now end,
     v_end,null,v_now,(select auth.uid()),v_now
   )
   on conflict (teacher_id) do update set
     status='active',
     current_period_start=excluded.current_period_start,
     current_period_end=excluded.current_period_end,
     grace_period_end=null,
     last_payment_at=v_now,
     updated_by=(select auth.uid()),
     updated_at=v_now;
 end if;
 update public.teacher_maintenance_payments
 set status=p_decision,
     admin_note=pg_catalog.left(pg_catalog.coalesce(p_admin_note,''),1000),
     reviewed_by=(select auth.uid()),
     reviewed_at=v_now
 where id=p_payment_id;
 return pg_catalog.jsonb_build_object('success',true,'payment_id',p_payment_id,'status',p_decision);
end;
$$;
revoke all on function public.review_teacher_maintenance_payment(uuid,text,text) from public,anon;
grant execute on function public.review_teacher_maintenance_payment(uuid,text,text) to authenticated;

-- The client may read submissions, but all decisions go through the atomic RPC.
drop policy if exists "Admins manage maintenance payments" on public.teacher_maintenance_payments;
drop policy if exists "Admins read maintenance payments" on public.teacher_maintenance_payments;
create policy "Admins read maintenance payments" on public.teacher_maintenance_payments
 for select to authenticated using(public.is_platform_admin());

-- Subscription periods are written only by the review RPC, never directly by a browser.
drop policy if exists "Admins manage maintenance subscriptions" on public.teacher_maintenance_subscriptions;
drop policy if exists "Admins read maintenance subscriptions" on public.teacher_maintenance_subscriptions;
create policy "Admins read maintenance subscriptions" on public.teacher_maintenance_subscriptions
 for select to authenticated using(public.is_platform_admin());
