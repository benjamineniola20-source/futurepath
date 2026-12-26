-- ScholarStep course quiz access and question-bank integration.\nalter table public.course_quizzes\n  add column if not exists lesson_id uuid references public.course_lessons(id) on delete set null;\ncreate index if not exists course_quizzes_lesson_idx on public.course_quizzes(lesson_id) where lesson_id is not null;\n
alter table public.course_quiz_questions
  add column if not exists source_question_id uuid references public.questions(id) on delete set null;

drop policy if exists "Course members read quizzes" on public.course_quizzes;
create policy "Course members read quizzes"
on public.course_quizzes for select to authenticated
using (
  public.is_platform_admin()
  or exists (select 1 from public.courses c where c.id = course_quizzes.course_id and c.teacher_id = (select auth.uid()))
  or (
    course_quizzes.status = 'published'
    and exists (select 1 from public.course_enrollments e where e.course_id = course_quizzes.course_id and e.student_id = (select auth.uid()))
  )
);

drop policy if exists "Students read own quiz attempts" on public.course_quiz_attempts;
create policy "Students read own quiz attempts"
on public.course_quiz_attempts for select to authenticated
using (student_id = (select auth.uid()));

create or replace function public.get_course_quiz_questions(p_quiz_id uuid)
returns table(question_id uuid, prompt text, options jsonb, sort_order integer, points integer)
language plpgsql security definer set search_path = ''
as $function$
declare v_course_id uuid; v_status text; v_teacher_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  select q.course_id,q.status,c.teacher_id into v_course_id,v_status,v_teacher_id
  from public.course_quizzes q join public.courses c on c.id=q.course_id where q.id=p_quiz_id;
  if not found then raise exception 'Quiz not found'; end if;
  if not (public.is_platform_admin() or v_teacher_id=(select auth.uid()) or
    (v_status='published' and exists(select 1 from public.course_enrollments e where e.course_id=v_course_id and e.student_id=(select auth.uid()))))
  then raise exception 'You are not allowed to access this quiz'; end if;
  return query select x.id,x.prompt,x.options,x.sort_order,x.points
  from public.course_quiz_questions x where x.quiz_id=p_quiz_id order by x.sort_order;
end;
$function$;

create or replace function public.submit_course_quiz(p_quiz_id uuid, p_answers jsonb)
returns table(attempt_id uuid, score integer, max_score integer, percentage numeric)
language plpgsql security definer set search_path = ''
as $function$
declare v_course_id uuid; v_status text; v_allowed integer; v_count integer; v_score integer; v_max integer; v_attempt uuid; v_question_count integer; v_answer_count integer;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if jsonb_typeof(p_answers) <> 'array' then raise exception 'Answers must be an array'; end if;
  select q.course_id,q.status,q.attempts_allowed into v_course_id,v_status,v_allowed from public.course_quizzes q where q.id=p_quiz_id;
  if not found or v_status <> 'published' then raise exception 'Quiz is not available'; end if;
  if not exists(select 1 from public.course_enrollments e where e.course_id=v_course_id and e.student_id=(select auth.uid())) then raise exception 'Enrol in this course first'; end if;
  select count(*) into v_count from public.course_quiz_attempts a where a.quiz_id=p_quiz_id and a.student_id=(select auth.uid());
  if v_count >= v_allowed then raise exception 'You have used all attempts for this quiz'; end if;
  select count(*) into v_question_count from public.course_quiz_questions x where x.quiz_id=p_quiz_id;
  select count(*) into v_answer_count from jsonb_array_elements(p_answers);
  if v_question_count=0 or v_answer_count <> v_question_count then raise exception 'Answer every question before submitting'; end if;
  if exists(select 1 from jsonb_array_elements(p_answers) a where not (a ? 'question_id') or not (a ? 'selected_option') or (a->>'question_id') !~* '^[0-9a-f-]{36}$' or (a->>'selected_option') !~ '^[0-5]$') then raise exception 'Invalid answer format'; end if;
  if (select count(distinct a->>'question_id') from jsonb_array_elements(p_answers) a) <> v_answer_count then raise exception 'Duplicate answers are not allowed'; end if;
  if exists(select 1 from jsonb_array_elements(p_answers) a left join public.course_quiz_questions x on x.id=(a->>'question_id')::uuid and x.quiz_id=p_quiz_id where x.id is null or (a->>'selected_option')::int >= jsonb_array_length(x.options)) then raise exception 'Invalid question or option'; end if;
  select coalesce(sum(case when (a->>'selected_option')::int=x.correct_option then x.points else 0 end),0)::int,coalesce(sum(x.points),0)::int into v_score,v_max
  from jsonb_array_elements(p_answers) a join public.course_quiz_questions x on x.id=(a->>'question_id')::uuid and x.quiz_id=p_quiz_id;
  insert into public.course_quiz_attempts(quiz_id,student_id,answers,score,max_score) values(p_quiz_id,(select auth.uid()),p_answers,v_score,v_max) returning id into v_attempt;
  return query select v_attempt,v_score,v_max,case when v_max=0 then 0::numeric else round((v_score::numeric/v_max::numeric)*100,2) end;
end;
$function$;

revoke all on function public.get_course_quiz_questions(uuid) from public,anon;
revoke all on function public.submit_course_quiz(uuid,jsonb) from public,anon;
grant execute on function public.get_course_quiz_questions(uuid) to authenticated;
grant execute on function public.submit_course_quiz(uuid,jsonb) to authenticated;
