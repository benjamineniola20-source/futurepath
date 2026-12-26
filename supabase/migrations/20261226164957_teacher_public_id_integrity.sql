-- Keep public teacher IDs system-issued and immutable.
-- The trigger runs as its owner so browser roles never need sequence privileges.
begin;

alter table public.teacher_profiles
  alter column teacher_id drop default;

create or replace function public.enforce_teacher_public_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    new.teacher_id := 'SS-TEA-' || lpad(nextval('public.scholarstep_teacher_id_seq')::text, 6, '0');
  else
    new.teacher_id := old.teacher_id;
  end if;
  return new;
end;
$function$;

revoke all on function public.enforce_teacher_public_id() from public, anon, authenticated;
revoke all on sequence public.scholarstep_teacher_id_seq from public, anon, authenticated;

drop trigger if exists enforce_teacher_public_id on public.teacher_profiles;
create trigger enforce_teacher_public_id
before insert or update of teacher_id
on public.teacher_profiles
for each row
execute function public.enforce_teacher_public_id();

comment on function public.enforce_teacher_public_id() is
  'Assigns immutable public ScholarStep teacher IDs; never accepts a client-supplied ID.';

commit;
