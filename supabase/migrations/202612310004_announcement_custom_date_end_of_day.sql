-- Allow a custom date through the end of the 90th calendar day.
drop policy if exists "Approved teachers publish announcements" on public.teacher_announcements;
create policy "Approved teachers publish announcements"
on public.teacher_announcements for insert to authenticated
with check (
 teacher_id = (select auth.uid())
 and exists (select 1 from public.teacher_profiles tp where tp.user_id=(select auth.uid()) and tp.application_status='approved')
 and expires_at > now()
 and expires_at <= now() + interval '91 days'
);
drop policy if exists "Teachers edit own announcements" on public.teacher_announcements;
create policy "Teachers edit own announcements"
on public.teacher_announcements for update to authenticated
using (teacher_id=(select auth.uid()))
with check (teacher_id=(select auth.uid()) and expires_at>now() and expires_at<=now()+interval '91 days');
