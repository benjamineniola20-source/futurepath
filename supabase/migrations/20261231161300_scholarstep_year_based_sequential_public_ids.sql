-- Correctly seed the numeric suffix for all existing sequential IDs.
update public.scholarstep_id_counters c
set last_number = greatest(
  c.last_number,
  coalesce((
    select max(regexp_replace(p.scholarstep_id, '^SS[0-9]{2}-', '')::bigint)
    from public.profiles p
    where c.role='student'
      and p.scholarstep_id ~ '^SS[0-9]{2}-[0-9]+$'
      and extract(year from p.created_at at time zone 'UTC')::integer=c.registration_year
  ),0),
  coalesce((
    select max(regexp_replace(t.teacher_id, '^ST[0-9]{2}-', '')::bigint)
    from public.teacher_profiles t
    where c.role='teacher'
      and t.teacher_id ~ '^ST[0-9]{2}-[0-9]+$'
      and extract(year from t.created_at at time zone 'UTC')::integer=c.registration_year
  ),0)
);
