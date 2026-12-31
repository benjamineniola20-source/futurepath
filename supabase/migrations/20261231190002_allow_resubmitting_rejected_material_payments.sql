drop policy if exists "Students resubmit rejected resource payment requests" on public.resource_payment_requests;
create policy "Students resubmit rejected resource payment requests"
  on public.resource_payment_requests for update to authenticated
  using (student_id = (select auth.uid()) and status = 'rejected')
  with check (student_id = (select auth.uid()) and status = 'pending');
