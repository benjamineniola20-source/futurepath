-- Ensure the year-based student ID allocator is actually invoked for profiles.
begin;

drop trigger if exists assign_scholarstep_id_on_profile_write on public.profiles;
create trigger assign_scholarstep_id_on_profile_write
before insert or update of role, scholarstep_id
on public.profiles
for each row execute function public.assign_scholarstep_id();

-- Backfill any student profiles created while the allocator trigger was absent.
update public.profiles
set scholarstep_id = null
where role = 'student'
  and scholarstep_id is null
  and not exists (
    select 1 from public.teacher_profiles t where t.user_id = profiles.id
  );

commit;
