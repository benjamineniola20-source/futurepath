drop policy if exists "Teachers and relevant students read announcements" on public.teacher_announcements;
drop policy if exists "Approved teacher announcements are visible on public profiles" on public.teacher_announcements;

create policy "Approved teacher announcements are visible on public profiles"
on public.teacher_announcements
for select
to authenticated
using (
  teacher_id = (select auth.uid())
  or is_platform_admin()
  or exists (
    select 1
    from public.teacher_profiles tp
    where tp.user_id = teacher_announcements.teacher_id
      and tp.application_status = 'approved'
  )
);
