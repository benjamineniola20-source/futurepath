-- Sequential, year-based public ScholarStep IDs.
-- Students: SSYY-NNN; teachers: STYY-NNN. Counters are transactional and IDs are never recycled.
begin;

create table if not exists public.scholarstep_id_counters (
  role text not null check (role in ('student','teacher')),
  registration_year integer not null check (registration_year between 2000 and 9999),
  last_number bigint not null check (last_number >= 0),
  primary key (role, registration_year)
);
revoke all on table public.scholarstep_id_counters from public, anon, authenticated;

create or replace function public.next_scholarstep_public_id(p_role text, p_created_at timestamptz)
returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_year integer := extract(year from coalesce(p_created_at, now()) at time zone 'UTC')::integer;
  v_number bigint;
  v_prefix text;
begin
  if p_role not in ('student','teacher') then raise exception 'Unsupported ScholarStep ID role'; end if;
  v_prefix := case when p_role='student' then 'SS' else 'ST' end;
  insert into public.scholarstep_id_counters(role, registration_year, last_number)
  values (p_role, v_year, 1)
  on conflict (role, registration_year)
  do update set last_number = public.scholarstep_id_counters.last_number + 1
  returning last_number into v_number;
  return v_prefix || right(v_year::text, 2) || '-' || lpad(v_number::text, 3, '0');
end;
$function$;
revoke all on function public.next_scholarstep_public_id(text,timestamptz) from public, anon, authenticated;

-- Re-number student accounts in registration order, excluding teacher accounts.
update public.profiles p
set scholarstep_id = '__SS_MIGRATING__' || replace(p.id::text,'-','')
where p.role='student'
  and not exists (select 1 from public.teacher_profiles t where t.user_id=p.id);
with ranked as (
  select p.id,
         extract(year from p.created_at at time zone 'UTC')::integer registration_year,
         row_number() over (partition by extract(year from p.created_at at time zone 'UTC')::integer order by p.created_at,p.id) seq
  from public.profiles p
  where p.role='student'
    and not exists (select 1 from public.teacher_profiles t where t.user_id=p.id)
)
update public.profiles p
set scholarstep_id='SS'||right(r.registration_year::text,2)||'-'||lpad(r.seq::text,3,'0')
from ranked r where p.id=r.id;

-- Teacher/admin accounts use their teacher ID and do not retain a student ID.
update public.profiles p set scholarstep_id=null
where p.role<>'student' or exists (select 1 from public.teacher_profiles t where t.user_id=p.id);

-- Temporarily disable the immutability trigger only for this controlled backfill.
alter table public.teacher_profiles disable trigger enforce_teacher_public_id;
update public.teacher_profiles
set teacher_id='__ST_MIGRATING__'||replace(user_id::text,'-','');
with ranked as (
  select t.user_id,
         extract(year from t.created_at at time zone 'UTC')::integer registration_year,
         row_number() over (partition by extract(year from t.created_at at time zone 'UTC')::integer order by t.created_at,t.user_id) seq
  from public.teacher_profiles t
)
update public.teacher_profiles t
set teacher_id='ST'||right(r.registration_year::text,2)||'-'||lpad(r.seq::text,3,'0')
from ranked r where t.user_id=r.user_id;
alter table public.teacher_profiles enable trigger enforce_teacher_public_id;

-- Seed each role/year counter to the highest issued ID.
insert into public.scholarstep_id_counters(role,registration_year,last_number)
select 'student',extract(year from p.created_at at time zone 'UTC')::integer,
       max(regexp_replace(p.scholarstep_id,'^SS[0-9]{2}-','')::bigint)
from public.profiles p where p.scholarstep_id ~ '^SS[0-9]{2}-[0-9]+$'
group by extract(year from p.created_at at time zone 'UTC')::integer
on conflict (role,registration_year) do update
set last_number=greatest(public.scholarstep_id_counters.last_number,excluded.last_number);

insert into public.scholarstep_id_counters(role,registration_year,last_number)
select 'teacher',extract(year from t.created_at at time zone 'UTC')::integer,
       max(regexp_replace(t.teacher_id,'^ST[0-9]{2}-','')::bigint)
from public.teacher_profiles t where t.teacher_id ~ '^ST[0-9]{2}-[0-9]+$'
group by extract(year from t.created_at at time zone 'UTC')::integer
on conflict (role,registration_year) do update
set last_number=greatest(public.scholarstep_id_counters.last_number,excluded.last_number);

create or replace function public.assign_scholarstep_id()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if new.role='student'
     and not exists (select 1 from public.teacher_profiles t where t.user_id=new.id) then
    if new.scholarstep_id is null or new.scholarstep_id='' then
      new.scholarstep_id:=public.next_scholarstep_public_id('student',coalesce(new.created_at,now()));
    end if;
  else
    new.scholarstep_id:=null;
  end if;
  return new;
end;
$function$;

create or replace function public.enforce_teacher_public_id()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if tg_op='INSERT' then
    new.teacher_id:=public.next_scholarstep_public_id('teacher',coalesce(new.created_at,now()));
    update public.profiles set scholarstep_id=null where id=new.user_id;
  else
    new.teacher_id:=old.teacher_id;
  end if;
  return new;
end;
$function$;

revoke all on function public.assign_scholarstep_id() from public, anon, authenticated;
revoke all on function public.enforce_teacher_public_id() from public, anon, authenticated;
comment on column public.profiles.scholarstep_id is 'System-issued sequential student ID in SSYY-NNN format; null for teacher/admin accounts.';
comment on column public.teacher_profiles.teacher_id is 'System-issued sequential teacher ID in STYY-NNN format; immutable and never recycled.';

commit;
