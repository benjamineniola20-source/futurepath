-- ScholarStep student points: separate academic, general and competition balances.
create table if not exists public.student_points_ledger (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('academic','general')),
  points integer not null check (points > 0),
  activity_type text not null,
  event_key text not null,
  description text not null,
  created_at timestamptz not null default now(),
  constraint student_points_ledger_student_event_unique unique (student_id,event_key)
);

create index if not exists student_points_ledger_student_created_idx
  on public.student_points_ledger(student_id,created_at desc);

alter table public.student_points_ledger enable row level security;
revoke all on public.student_points_ledger from anon, authenticated;
grant select on public.student_points_ledger to authenticated;
drop policy if exists "Students read their own points history" on public.student_points_ledger;
create policy "Students read their own points history"
  on public.student_points_ledger for select to authenticated
  using ((select auth.uid()) = student_id);

create or replace function public.award_student_points(
  p_student_id uuid,p_category text,p_points integer,p_activity_type text,p_event_key text,p_description text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_today_points integer := 0; v_daily_cap integer; v_award integer;
begin
  if p_student_id is null or p_points is null or p_points <= 0
     or p_category not in ('academic','general') or coalesce(p_event_key,'') = '' then return; end if;
  if not exists (select 1 from public.profiles where id=p_student_id and role='student') then return; end if;
  v_daily_cap := case when p_category='academic' then 50 else 20 end;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_student_id::text || ':' || p_category || ':' || current_date::text,0));
  select coalesce(sum(l.points),0)::integer into v_today_points
    from public.student_points_ledger l
   where l.student_id=p_student_id and l.category=p_category
     and l.created_at >= date_trunc('day',now());
  v_award := least(p_points,greatest(0,v_daily_cap-v_today_points));
  if v_award <= 0 then return; end if;
  insert into public.student_points_ledger(student_id,category,points,activity_type,event_key,description)
  values(p_student_id,p_category,v_award,p_activity_type,p_event_key,p_description)
  on conflict (student_id,event_key) do nothing;
end;
$$;

create or replace function public.award_academic_points_for_cbt()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_points integer;
begin
  if old.submitted_at is null and new.submitted_at is not null
     and new.mode in ('quiz','practice','mock') and new.total_questions > 0 then
    v_points := 5 + least(greatest(coalesce(new.correct_answers,0),0),20);
    perform public.award_student_points(new.user_id,'academic',v_points,'cbt_completion',
      'cbt_attempt:' || new.id::text,
      'Completed a CBT practice session (' || coalesce(new.correct_answers,0)::text || '/' || new.total_questions::text || ' correct)');
  end if;
  return new;
end;
$$;
drop trigger if exists award_academic_points_after_cbt on public.attempts;
create trigger award_academic_points_after_cbt after update of submitted_at on public.attempts
for each row execute function public.award_academic_points_for_cbt();

create or replace function public.award_academic_points_for_lesson()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.completed_at is not null and (tg_op='INSERT' or old.completed_at is null) then
    perform public.award_student_points(new.student_id,'academic',3,'lesson_completion',
      'lesson_completed:' || new.lesson_id::text,'Completed a course lesson');
  end if;
  return new;
end;
$$;
drop trigger if exists award_academic_points_after_lesson on public.lesson_progress;
create trigger award_academic_points_after_lesson after insert or update of completed_at on public.lesson_progress
for each row execute function public.award_academic_points_for_lesson();

create or replace function public.award_general_points_for_follow()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.award_student_points(new.student_id,'general',2,'teacher_follow',
    'teacher_followed:' || new.teacher_id::text,'Followed a verified teacher');
  return new;
end;
$$;
drop trigger if exists award_general_points_after_teacher_follow on public.teacher_follows;
create trigger award_general_points_after_teacher_follow after insert on public.teacher_follows
for each row execute function public.award_general_points_for_follow();

create or replace function public.award_general_points_for_enrollment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.award_student_points(new.student_id,'general',5,'course_enrollment',
    'course_enrolled:' || new.course_id::text,'Enrolled in a course');
  return new;
end;
$$;
drop trigger if exists award_general_points_after_course_enrollment on public.course_enrollments;
create trigger award_general_points_after_course_enrollment after insert on public.course_enrollments
for each row execute function public.award_general_points_for_enrollment();

create or replace function public.award_general_points_for_review()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.award_student_points(new.student_id,'general',3,'course_review',
    'course_reviewed:' || new.course_id::text,'Submitted a course tutor review');
  return new;
end;
$$;
drop trigger if exists award_general_points_after_course_review on public.course_tutor_reviews;
create trigger award_general_points_after_course_review after insert on public.course_tutor_reviews
for each row execute function public.award_general_points_for_review();

create or replace function public.get_student_points_summary()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid(); v_academic integer := 0; v_general integer := 0;
  v_competition numeric := 0; v_weekly_competition numeric := 0; v_activity jsonb := '[]'::jsonb;
begin
  if v_user is null then raise exception 'Sign in required'; end if;
  select coalesce(sum(points) filter(where category='academic'),0)::integer,
         coalesce(sum(points) filter(where category='general'),0)::integer
    into v_academic,v_general from public.student_points_ledger where student_id=v_user;
  select coalesce(sum(a.points_earned),0)::numeric,
         coalesce(sum(a.points_earned) filter(where c.challenge_type='weekly'
           and a.submitted_at >= date_trunc('week',now())
           and a.submitted_at < date_trunc('week',now()) + interval '1 week'),0)::numeric
    into v_competition,v_weekly_competition
    from public.special_challenge_attempts a join public.special_challenges c on c.id=a.challenge_id
   where a.user_id=v_user and a.status='submitted';
  select coalesce(jsonb_agg(x.row_data order by x.created_at desc),'[]'::jsonb) into v_activity
    from (select jsonb_build_object('category',l.category,'points',l.points,'activity_type',l.activity_type,
      'description',l.description,'created_at',l.created_at) as row_data,l.created_at
      from public.student_points_ledger l where l.student_id=v_user
      order by l.created_at desc limit 15) x;
  return jsonb_build_object('academic_points',v_academic,'general_points',v_general,
    'competition_points',v_competition,'weekly_competition_points',v_weekly_competition,
    'lifetime_points',v_academic+v_general+v_competition,'activity',v_activity);
end;
$$;

revoke all on function public.award_student_points(uuid,text,integer,text,text,text) from public,anon,authenticated;
revoke all on function public.award_academic_points_for_cbt() from public,anon,authenticated;
revoke all on function public.award_academic_points_for_lesson() from public,anon,authenticated;
revoke all on function public.award_general_points_for_follow() from public,anon,authenticated;
revoke all on function public.award_general_points_for_enrollment() from public,anon,authenticated;
revoke all on function public.award_general_points_for_review() from public,anon,authenticated;
revoke all on function public.get_student_points_summary() from public,anon;
grant execute on function public.get_student_points_summary() to authenticated;
