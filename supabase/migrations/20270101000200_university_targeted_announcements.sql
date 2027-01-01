alter table public.announcements add column if not exists target_university text;
comment on column public.announcements.target_university is 'Optional university audience; NULL means all students.';
drop policy if exists "Published announcements readable by students" on public.announcements;
create policy "Published announcements readable by their audience"
on public.announcements
for select
to authenticated
using (
  (published = true and (
    target_university is null
    or target_university = (
      select p.target_university
      from public.profiles p
      where p.id = (select auth.uid())
    )
  ))
  or (select private.is_admin())
);
