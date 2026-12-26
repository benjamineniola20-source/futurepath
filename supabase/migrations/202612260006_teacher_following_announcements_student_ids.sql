-- ScholarStep teacher following, announcements and permanent student IDs.
alter table public.profiles add column if not exists scholarstep_id text;
update public.profiles set scholarstep_id='SS-'||to_char(created_at at time zone 'UTC','YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)) where scholarstep_id is null or scholarstep_id='';
create unique index if not exists profiles_scholarstep_id_uidx on public.profiles(scholarstep_id);
create or replace function public.assign_scholarstep_id() returns trigger language plpgsql set search_path=public as $$
begin
 if new.scholarstep_id is null or new.scholarstep_id='' then
  new.scholarstep_id:='SS-'||to_char(coalesce(new.created_at,now()) at time zone 'UTC','YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 end if; return new;
end; $$;
drop trigger if exists profiles_assign_scholarstep_id on public.profiles;
create trigger profiles_assign_scholarstep_id before insert on public.profiles for each row execute function public.assign_scholarstep_id();

create table if not exists public.teacher_follows(id uuid primary key default gen_random_uuid(),student_id uuid not null references auth.users(id) on delete cascade,teacher_id uuid not null references auth.users(id) on delete cascade,created_at timestamptz not null default now(),constraint teacher_follows_not_self check(student_id<>teacher_id),constraint teacher_follows_unique unique(student_id,teacher_id));
alter table public.teacher_follows enable row level security;
grant select,insert,delete on public.teacher_follows to authenticated;
drop policy if exists "Students and followed teachers read follows" on public.teacher_follows;
create policy "Students and followed teachers read follows" on public.teacher_follows for select to authenticated using(student_id=(select auth.uid()) or teacher_id=(select auth.uid()) or public.is_platform_admin());
drop policy if exists "Students follow approved teachers" on public.teacher_follows;
create policy "Students follow approved teachers" on public.teacher_follows for insert to authenticated with check(student_id=(select auth.uid()) and exists(select 1 from public.teacher_profiles tp where tp.user_id=teacher_id and tp.application_status='approved'));
drop policy if exists "Students unfollow teachers" on public.teacher_follows;
create policy "Students unfollow teachers" on public.teacher_follows for delete to authenticated using(student_id=(select auth.uid()));

drop policy if exists "Authenticated users discover approved teachers" on public.teacher_profiles;
create policy "Authenticated users discover approved teachers" on public.teacher_profiles for select to authenticated using(application_status='approved' or user_id=(select auth.uid()) or public.is_platform_admin());

create table if not exists public.teacher_announcements(id uuid primary key default gen_random_uuid(),teacher_id uuid not null references auth.users(id) on delete cascade,title text not null check(length(trim(title)) between 3 and 120),message text not null check(length(trim(message)) between 3 and 3000),category text not null default 'General',course_id uuid references public.courses(id) on delete set null,created_at timestamptz not null default now(),expires_at timestamptz not null default(now()+interval '30 days'));
create index if not exists teacher_announcements_teacher_created_idx on public.teacher_announcements(teacher_id,created_at desc);
create index if not exists teacher_announcements_expiry_idx on public.teacher_announcements(expires_at);
alter table public.teacher_announcements enable row level security;
grant select,insert,update,delete on public.teacher_announcements to authenticated;
drop policy if exists "Teachers and relevant students read announcements" on public.teacher_announcements;
create policy "Teachers and relevant students read announcements" on public.teacher_announcements for select to authenticated using(teacher_id=(select auth.uid()) or exists(select 1 from public.teacher_follows f where f.teacher_id=teacher_announcements.teacher_id and f.student_id=(select auth.uid())) or exists(select 1 from public.course_enrollments e join public.courses c on c.id=e.course_id where c.teacher_id=teacher_announcements.teacher_id and e.student_id=(select auth.uid())) or public.is_platform_admin());
drop policy if exists "Approved teachers publish announcements" on public.teacher_announcements;
create policy "Approved teachers publish announcements" on public.teacher_announcements for insert to authenticated with check(teacher_id=(select auth.uid()) and exists(select 1 from public.teacher_profiles tp where tp.user_id=(select auth.uid()) and tp.application_status='approved') and expires_at>now() and expires_at<=now()+interval '31 days');
drop policy if exists "Teachers edit own announcements" on public.teacher_announcements;
create policy "Teachers edit own announcements" on public.teacher_announcements for update to authenticated using(teacher_id=(select auth.uid())) with check(teacher_id=(select auth.uid()) and expires_at>now() and expires_at<=now()+interval '31 days');
drop policy if exists "Teachers delete own announcements" on public.teacher_announcements;
create policy "Teachers delete own announcements" on public.teacher_announcements for delete to authenticated using(teacher_id=(select auth.uid()));
