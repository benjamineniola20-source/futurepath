-- Independent classroom assessments with timed availability and delayed result release.
-- Results are retained; archive is a visibility state, not destructive deletion.
create table if not exists public.classroom_assessments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 140),
  subject text not null check (char_length(trim(subject)) between 2 and 100),
  class_group text not null default '',
  instructions text not null default '',
  opens_at timestamptz not null default now(),
  due_at timestamptz not null,
  results_at timestamptz not null,
  duration_minutes integer not null default 30 check (duration_minutes between 1 and 240),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint classroom_assessment_schedule_check check (due_at > opens_at and results_at >= due_at)
);
create table if not exists public.classroom_assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.classroom_assessments(id) on delete cascade,
  prompt text not null check (char_length(trim(prompt)) >= 5),
  options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options) between 2 and 6),
  correct_option smallint not null check (correct_option between 0 and 5),
  explanation text not null default '',
  points integer not null default 1 check (points between 1 and 100),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.classroom_assessment_submissions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.classroom_assessments(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  score integer not null default 0,
  max_score integer not null default 0,
  submitted_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);
create index if not exists classroom_assessments_student_schedule_idx on public.classroom_assessments(status, opens_at, due_at, results_at);
create index if not exists classroom_assessment_questions_order_idx on public.classroom_assessment_questions(assessment_id, sort_order);
create index if not exists classroom_assessment_submissions_rank_idx on public.classroom_assessment_submissions(assessment_id, score desc, submitted_at asc);
alter table public.classroom_assessments enable row level security;
alter table public.classroom_assessment_questions enable row level security;
alter table public.classroom_assessment_submissions enable row level security;
drop policy if exists "Teachers manage own classroom assessments" on public.classroom_assessments;
create policy "Teachers manage own classroom assessments" on public.classroom_assessments for all to authenticated
using (teacher_id=(select auth.uid()) and exists(select 1 from public.teacher_profiles tp where tp.user_id=(select auth.uid()) and tp.application_status='approved'))
with check (teacher_id=(select auth.uid()) and exists(select 1 from public.teacher_profiles tp where tp.user_id=(select auth.uid()) and tp.application_status='approved'));
drop policy if exists "Students view published classroom assessments" on public.classroom_assessments;
create policy "Students view published classroom assessments" on public.classroom_assessments for select to authenticated using (status='published' and (select auth.uid()) is not null);
drop policy if exists "Teachers manage own assessment questions" on public.classroom_assessment_questions;
create policy "Teachers manage own assessment questions" on public.classroom_assessment_questions for all to authenticated
using (exists(select 1 from public.classroom_assessments a where a.id=assessment_id and a.teacher_id=(select auth.uid())))
with check (exists(select 1 from public.classroom_assessments a where a.id=assessment_id and a.teacher_id=(select auth.uid())));
drop policy if exists "Teachers view assessment submissions" on public.classroom_assessment_submissions;
create policy "Teachers view assessment submissions" on public.classroom_assessment_submissions for select to authenticated
using (exists(select 1 from public.classroom_assessments a where a.id=assessment_id and a.teacher_id=(select auth.uid())));
drop policy if exists "Students view own released assessment result" on public.classroom_assessment_submissions;
create policy "Students view own released assessment result" on public.classroom_assessment_submissions for select to authenticated
using (student_id=(select auth.uid()) and exists(select 1 from public.classroom_assessments a where a.id=assessment_id and a.status='published' and now()>=a.results_at));
revoke all on public.classroom_assessment_questions from anon, authenticated;
grant select, insert, update, delete on public.classroom_assessments to authenticated;
grant select, insert, update, delete on public.classroom_assessment_questions to authenticated;
grant select on public.classroom_assessment_submissions to authenticated;
create or replace function public.get_classroom_assessment_questions(p_assessment_id uuid)
returns table(question_id uuid,prompt text,options jsonb,points integer,sort_order integer)
language sql stable security definer set search_path=public
as $$ select q.id,q.prompt,q.options,q.points,q.sort_order from public.classroom_assessment_questions q
join public.classroom_assessments a on a.id=q.assessment_id
where a.id=p_assessment_id and a.status='published' and now() between a.opens_at and a.due_at and auth.uid() is not null
order by q.sort_order,q.created_at $$;
create or replace function public.submit_classroom_assessment(p_assessment_id uuid,p_answers jsonb)
returns table(score integer,max_score integer,submitted_at timestamptz)
language plpgsql security definer set search_path=public
as $$
declare a public.classroom_assessments%rowtype; q record; v_score integer:=0; v_max integer:=0; v_submitted timestamptz:=now();
begin
 if auth.uid() is null then raise exception 'Sign in to submit this assessment.'; end if;
 select * into a from public.classroom_assessments where id=p_assessment_id and status='published';
 if not found then raise exception 'This assessment is unavailable.'; end if;
 if now()<a.opens_at then raise exception 'This assessment has not opened yet.'; end if;
 if now()>a.due_at then raise exception 'The submission deadline has passed.'; end if;
 if exists(select 1 from public.classroom_assessment_submissions s where s.assessment_id=p_assessment_id and s.student_id=auth.uid()) then raise exception 'You have already submitted this assessment.'; end if;
 for q in select correct_option,points,id from public.classroom_assessment_questions where assessment_id=p_assessment_id loop
   v_max:=v_max+q.points;
   if (p_answers->>q.id::text) ~ '^[0-5]$' and (p_answers->>q.id::text)::integer=q.correct_option then v_score:=v_score+q.points; end if;
 end loop;
 if v_max=0 then raise exception 'This assessment has no questions.'; end if;
 insert into public.classroom_assessment_submissions(assessment_id,student_id,answers,score,max_score,submitted_at)
 values(p_assessment_id,auth.uid(),coalesce(p_answers,'{}'::jsonb),v_score,v_max,v_submitted);
 return query select v_score,v_max,v_submitted;
end; $$;
revoke all on function public.get_classroom_assessment_questions(uuid) from public,anon;
revoke all on function public.submit_classroom_assessment(uuid,jsonb) from public,anon;
grant execute on function public.get_classroom_assessment_questions(uuid) to authenticated;
grant execute on function public.submit_classroom_assessment(uuid,jsonb) to authenticated;
