-- Backfill legacy teacher IDs in creation order while preserving the immutable-ID trigger.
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

insert into public.scholarstep_id_counters(role,registration_year,last_number)
select 'teacher',extract(year from t.created_at at time zone 'UTC')::integer,
       max(regexp_replace(t.teacher_id,'^ST[0-9]{2}-','')::bigint)
from public.teacher_profiles t where t.teacher_id ~ '^ST[0-9]{2}-[0-9]+$'
group by extract(year from t.created_at at time zone 'UTC')::integer
on conflict (role,registration_year) do update
set last_number=greatest(public.scholarstep_id_counters.last_number,excluded.last_number);
