drop policy if exists "Teachers submit own maintenance payment" on public.teacher_maintenance_payments;
create policy "Teachers submit own maintenance payment" on public.teacher_maintenance_payments for insert to authenticated with check (
 teacher_id=(select auth.uid()) and status='pending' and reviewed_by is null and reviewed_at is null
 and exists(select 1 from public.teacher_profiles tp where tp.user_id=(select auth.uid()) and tp.application_status='approved')
 and exists(select 1 from public.teacher_maintenance_settings ms where ms.id=1 and ms.enabled=true and ms.monthly_fee_ngn=amount_ngn)
);