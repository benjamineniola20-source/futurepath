begin;
alter table public.profiles add column if not exists student_stream text not null default '';
alter table public.courses add column if not exists student_stream text not null default 'All streams';
alter table public.profiles drop constraint if exists profiles_student_stream_check;
alter table public.profiles add constraint profiles_student_stream_check check (student_stream in ('','Science','Social Science','Commercial'));
alter table public.courses drop constraint if exists courses_student_stream_check;
alter table public.courses add constraint courses_student_stream_check check (student_stream in ('All streams','Science','Social Science','Commercial'));
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles(
    id, full_name, phone, education_level, class_level, learning_goals, subjects_of_interest, student_stream
  ) values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    coalesce(new.raw_user_meta_data->>'phone',''),
    coalesce(new.raw_user_meta_data->>'education_level',''),
    coalesce(new.raw_user_meta_data->>'class_level',''),
    coalesce(array(select jsonb_array_elements_text(coalesce(new.raw_user_meta_data->'learning_goals','[]'::jsonb))),'{}'),
    coalesce(array(select jsonb_array_elements_text(coalesce(new.raw_user_meta_data->'subjects_of_interest','[]'::jsonb))),'{}'),
    coalesce(new.raw_user_meta_data->>'student_stream','')
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    phone = excluded.phone,
    education_level = excluded.education_level,
    class_level = excluded.class_level,
    learning_goals = excluded.learning_goals,
    subjects_of_interest = excluded.subjects_of_interest,
    student_stream = excluded.student_stream;
  return new;
end;
$function$;
commit;