-- Tighten classroom assessment audience access and expose safe one-attempt status.
drop policy if exists "Students view published classroom assessments" on public.classroom_assessments;
create policy "Students view published classroom assessments for their class"
on public.classroom_assessments for select to authenticated
using (
  status = 'published'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'student'
      and (
        coalesce(trim(class_group),'') = ''
        or lower(trim(class_group)) in ('all','all students')
        or lower(trim(class_group)) = lower(coalesce(p.class_level,''))
        or lower(trim(class_group)) = lower(coalesce(p.student_stream,''))
      )
  )
);

alter table public.classroom_assessment_questions
  drop constraint if exists classroom_assessment_questions_correct_option_valid;
alter table public.classroom_assessment_questions
  add constraint classroom_assessment_questions_correct_option_valid
  check (
    jsonb_typeof(options) = 'array'
    and jsonb_array_length(options) >= 2
    and correct_option >= 0
    and correct_option < jsonb_array_length(options)
  );

create or replace function public.get_classroom_assessment_questions(p_assessment_id uuid)
returns table(question_id uuid,prompt text,options jsonb,points integer,sort_order integer)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id,q.prompt,q.options,q.points,q.sort_order
  from public.classroom_assessment_questions q
  join public.classroom_assessments a on a.id=q.assessment_id
  join public.profiles p on p.id=auth.uid()
  where a.id=p_assessment_id
    and a.status='published'
    and p.role='student'
    and (
      coalesce(trim(a.class_group),'')=''
      or lower(trim(a.class_group)) in ('all','all students')
      or lower(trim(a.class_group))=lower(coalesce(p.class_level,''))
      or lower(trim(a.class_group))=lower(coalesce(p.student_stream,''))
    )
    and now() between a.opens_at and a.due_at
  order by q.sort_order,q.created_at;
$$;

create or replace function public.submit_classroom_assessment(p_assessment_id uuid,p_answers jsonb)
returns table(score integer,max_score integer,submitted_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.classroom_assessments%rowtype;
  q record;
  v_score integer:=0;
  v_max integer:=0;
  v_submitted timestamptz:=now();
  v_role text;
begin
  if auth.uid() is null then raise exception 'Sign in to submit this assessment.'; end if;
  select role into v_role from public.profiles where id=auth.uid();
  if v_role <> 'student' then raise exception 'Only students can submit classroom assessments.'; end if;
  select * into a from public.classroom_assessments where id=p_assessment_id and status='published';
  if not found then raise exception 'This assessment is unavailable.'; end if;
  if not (
    coalesce(trim(a.class_group),'')=''
    or lower(trim(a.class_group)) in ('all','all students')
    or exists(select 1 from public.profiles p where p.id=auth.uid() and (
      lower(trim(a.class_group))=lower(coalesce(p.class_level,''))
      or lower(trim(a.class_group))=lower(coalesce(p.student_stream,''))
    ))
  ) then raise exception 'This assessment is not assigned to your class.'; end if;
  if now()<a.opens_at then raise exception 'This assessment has not opened yet.'; end if;
  if now()>a.due_at then raise exception 'The submission deadline has passed.'; end if;
  if exists(select 1 from public.classroom_assessment_submissions s where s.assessment_id=p_assessment_id and s.student_id=auth.uid()) then
    raise exception 'You have already submitted this assessment.'; end if;
  for q in select correct_option,points,id from public.classroom_assessment_questions where assessment_id=p_assessment_id loop
    v_max:=v_max+q.points;
    if (p_answers->>q.id::text) ~ '^[0-5]$' and (p_answers->>q.id::text)::integer=q.correct_option then v_score:=v_score+q.points; end if;
  end loop;
  if v_max=0 then raise exception 'This assessment has no questions.'; end if;
  insert into public.classroom_assessment_submissions(assessment_id,student_id,answers,score,max_score,submitted_at)
  values(p_assessment_id,auth.uid(),coalesce(p_answers,'{}'::jsonb),v_score,v_max,v_submitted);
  return query select v_score,v_max,v_submitted;
end;
$$;

create or replace function public.get_my_classroom_assessment_status()
returns table(assessment_id uuid,submitted_at timestamptz,score integer,max_score integer,results_released boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.assessment_id,s.submitted_at,
    case when now()>=a.results_at then s.score else null end,
    case when now()>=a.results_at then s.max_score else null end,
    (now()>=a.results_at)
  from public.classroom_assessment_submissions s
  join public.classroom_assessments a on a.id=s.assessment_id
  where s.student_id=auth.uid();
$$;
revoke all on function public.get_my_classroom_assessment_status() from public,anon;
grant execute on function public.get_my_classroom_assessment_status() to authenticated;
