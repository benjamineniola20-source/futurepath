create table if not exists public.classroom_assessment_sessions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.classroom_assessments(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique(assessment_id,student_id)
);
alter table public.classroom_assessment_sessions enable row level security;
revoke all on public.classroom_assessment_sessions from anon,authenticated;

create or replace function public.start_classroom_assessment(p_assessment_id uuid)
returns table(started_at timestamptz,expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.classroom_assessments%rowtype;
  v_role text;
  s public.classroom_assessment_sessions%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to start this assessment.'; end if;
  select role into v_role from public.profiles where id=auth.uid();
  if v_role <> 'student' then raise exception 'Only students can take classroom assessments.'; end if;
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
  if exists(select 1 from public.classroom_assessment_submissions where assessment_id=p_assessment_id and student_id=auth.uid()) then
    raise exception 'You have already submitted this assessment.'; end if;
  insert into public.classroom_assessment_sessions(assessment_id,student_id,expires_at)
  values(p_assessment_id,auth.uid(),least(now()+make_interval(mins=>a.duration_minutes),a.due_at))
  on conflict(assessment_id,student_id) do nothing;
  select * into s from public.classroom_assessment_sessions where assessment_id=p_assessment_id and student_id=auth.uid();
  if now()>s.expires_at then raise exception 'Your assessment time has expired.'; end if;
  return query select s.started_at,s.expires_at;
end;
$$;
revoke all on function public.start_classroom_assessment(uuid) from public,anon;
grant execute on function public.start_classroom_assessment(uuid) to authenticated;

create or replace function public.submit_classroom_assessment(p_assessment_id uuid,p_answers jsonb)
returns table(score integer,max_score integer,submitted_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.classroom_assessments%rowtype;
  q record;
  s public.classroom_assessment_sessions%rowtype;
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
  if now()>a.due_at then raise exception 'The submission deadline has passed.'; end if;
  select * into s from public.classroom_assessment_sessions where assessment_id=p_assessment_id and student_id=auth.uid();
  if not found then raise exception 'Start the assessment before submitting.'; end if;
  if now()>s.expires_at then raise exception 'Your assessment time has expired.'; end if;
  if exists(select 1 from public.classroom_assessment_submissions where assessment_id=p_assessment_id and student_id=auth.uid()) then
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
revoke all on function public.submit_classroom_assessment(uuid,jsonb) from public,anon;
grant execute on function public.submit_classroom_assessment(uuid,jsonb) to authenticated;

create or replace function public.get_classroom_assessment_review(p_assessment_id uuid)
returns table(question_id uuid,prompt text,options jsonb,correct_option smallint,explanation text,points integer,student_option integer)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id,q.prompt,q.options,q.correct_option,q.explanation,q.points,
         case when s.answers ? q.id::text then (s.answers->>q.id::text)::integer else null end
  from public.classroom_assessment_questions q
  join public.classroom_assessments a on a.id=q.assessment_id
  join public.classroom_assessment_submissions s on s.assessment_id=a.id and s.student_id=auth.uid()
  where a.id=p_assessment_id
    and now()>=a.results_at
    and now()<a.results_at+interval '7 days'
  order by q.sort_order,q.created_at;
$$;
revoke all on function public.get_classroom_assessment_review(uuid) from public,anon;
grant execute on function public.get_classroom_assessment_review(uuid) to authenticated;
