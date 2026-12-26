-- Allow the owning approved teacher or platform admin to revoke one student's
-- course enrolment by permanent ScholarStep ID. Academic submissions remain intact.
create or replace function public.teacher_revoke_course_access(
  p_course_id uuid,
  p_student_scholarstep_id text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_teacher_id uuid;
  v_student_id uuid;
  v_student_name text;
begin
  if v_actor is null then raise exception 'Sign in required'; end if;
  select c.teacher_id into v_teacher_id from public.courses c where c.id = p_course_id;
  if not found then raise exception 'Course not found'; end if;
  if v_actor <> v_teacher_id and not public.is_platform_admin() then
    raise exception 'Only this course teacher or a platform administrator can change course access';
  end if;
  if v_actor = v_teacher_id and not public.is_approved_teacher() then
    raise exception 'Approved teacher access required';
  end if;
  select p.id, coalesce(nullif(p.full_name, ''), 'Student')
    into v_student_id, v_student_name
  from public.profiles p
  where upper(p.scholarstep_id) = upper(trim(p_student_scholarstep_id))
    and p.role = 'student'
  limit 1;
  if v_student_id is null then raise exception 'No student account was found with that ScholarStep ID'; end if;
  delete from public.course_enrollments where course_id = p_course_id and student_id = v_student_id;
  if not found then raise exception 'This student does not currently have access to this course'; end if;
  return v_student_name;
end;
$$;
revoke all on function public.teacher_revoke_course_access(uuid, text) from public, anon;
grant execute on function public.teacher_revoke_course_access(uuid, text) to authenticated;
