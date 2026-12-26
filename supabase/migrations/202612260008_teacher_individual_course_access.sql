create or replace function public.teacher_grant_course_access(p_course_id uuid, p_student_scholarstep_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_course courses%rowtype;
  v_student profiles%rowtype;
begin
  if v_actor is null then
    raise exception 'Please sign in to manage course access.';
  end if;

  select * into v_course from public.courses where id = p_course_id;
  if not found then raise exception 'Course not found.'; end if;

  if not public.is_platform_admin() then
    if v_course.teacher_id <> v_actor or not public.is_approved_teacher() then
      raise exception 'Only the approved course teacher can grant access.';
    end if;
  end if;

  select * into v_student
  from public.profiles
  where upper(scholarstep_id) = upper(trim(p_student_scholarstep_id))
    and role = 'student';

  if not found then
    raise exception 'No student account matches that ScholarStep ID.';
  end if;

  insert into public.course_enrollments(course_id, student_id)
  values (p_course_id, v_student.id)
  on conflict (course_id, student_id) do nothing;

  return coalesce(v_student.full_name, 'Student');
end;
$$;

revoke all on function public.teacher_grant_course_access(uuid, text) from public;
grant execute on function public.teacher_grant_course_access(uuid, text) to authenticated;

comment on function public.teacher_grant_course_access(uuid, text) is
'Allows an approved course teacher or platform admin to grant course access to one identified student by permanent ScholarStep ID. Forwarded links alone never grant access.';
