-- Give every teacher a permanent, human-readable ScholarStep identity.
-- IDs are allocated once and never depend on a teacher's editable display name.
create sequence if not exists public.scholarstep_teacher_id_seq start with 100001;

alter table public.teacher_profiles
  add column if not exists teacher_id text;

update public.teacher_profiles
set teacher_id = 'SS-TEA-' || lpad(nextval('public.scholarstep_teacher_id_seq')::text, 6, '0')
where teacher_id is null;

alter table public.teacher_profiles
  alter column teacher_id set default
    ('SS-TEA-' || lpad(nextval('public.scholarstep_teacher_id_seq')::text, 6, '0')),
  alter column teacher_id set not null;

create unique index if not exists teacher_profiles_teacher_id_uidx
  on public.teacher_profiles (teacher_id);

comment on column public.teacher_profiles.teacher_id is
  'Permanent public-facing ScholarStep teacher ID. Do not edit or recycle.';
