-- Keep one authoritative allocator trigger for all student profile writes.
begin;

drop trigger if exists profiles_assign_scholarstep_id on public.profiles;
drop trigger if exists assign_scholarstep_id_on_profile_write on public.profiles;
create trigger assign_scholarstep_id_on_profile_write
before insert or update of role, scholarstep_id
on public.profiles
for each row execute function public.assign_scholarstep_id();

-- Any student row missing an ID is assigned through the trigger above.
update public.profiles p
set scholarstep_id = null
where p.role = 'student'
  and nullif(trim(p.scholarstep_id), '') is null
  and not exists (
    select 1 from public.teacher_profiles t where t.user_id = p.id
  );

commit;
