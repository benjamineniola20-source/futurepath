-- ScholarStep server-enforced course quiz sessions.
-- Apply after scholarstep_secure_course_quizzes migrations.

alter table public.course_quiz_attempts
  add column if not exists status text not null default 'submitted',
  add column if not exists started_at timestamptz,
  add column if not exists expires_at timestamptz;

update public.course_quiz_attempts
set status = 'submitted',
    started_at = coalesce(started_at, submitted_at),
    expires_at = coalesce(expires_at, submitted_at)
where started_at is null or expires_at is null or status is null;

alter table public.course_quiz_attempts
  alter column started_at set default now(),
  alter column expires_at set default now();

create index if not exists course_quiz_attempts_student_quiz_status_idx
  on public.course_quiz_attempts (student_id, quiz_id, status);

drop function if exists public.start_course_quiz(uuid);
create function public.start_course_quiz(p_quiz_id uuid)
returns table(attempt_id uuid, expires_at timestamptz, saved_answers jsonb)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_course_id uuid;
  v_status text;
  v_allowed integer;
  v_minutes integer;
  v_count integer;
  v_attempt public.course_quiz_attempts%rowtype;
  v_started timestamptz := now();
  v_expires timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  select q.course_id, q.status, q.attempts_allowed, q.time_limit_minutes
    into v_course_id, v_status, v_allowed, v_minutes
  from public.course_quizzes q where q.id = p_quiz_id for update;
  if not found or v_status <> 'published' then raise exception 'Quiz is not available'; end if;
  if not exists (select 1 from public.course_enrollments e
    where e.course_id = v_course_id and e.student_id = (select auth.uid())) then
    raise exception 'Enrol in this course first';
  end if;
  select * into v_attempt from public.course_quiz_attempts a
  where a.quiz_id = p_quiz_id and a.student_id = (select auth.uid())
    and a.status = 'in_progress'
  order by a.started_at desc limit 1 for update;
  if found then
    return query select v_attempt.id, v_attempt.expires_at, coalesce(v_attempt.answers, '{}'::jsonb);
    return;
  end if;
  select count(*) into v_count from public.course_quiz_attempts a
  where a.quiz_id = p_quiz_id and a.student_id = (select auth.uid());
  if v_count >= greatest(1, coalesce(v_allowed, 1)) then
    raise exception 'You have used all attempts for this quiz';
  end if;
  v_expires := v_started + make_interval(mins => greatest(1, least(240, coalesce(v_minutes, 15))));
  insert into public.course_quiz_attempts
    (quiz_id, student_id, answers, score, max_score, submitted_at, status, started_at, expires_at)
  values (p_quiz_id, (select auth.uid()), '{}'::jsonb, 0, 0, v_expires, 'in_progress', v_started, v_expires)
  returning * into v_attempt;
  return query select v_attempt.id, v_attempt.expires_at, coalesce(v_attempt.answers, '{}'::jsonb);
end;
$function$;

create or replace function public.save_course_quiz_answer(
  p_attempt_id uuid, p_question_id uuid, p_selected_option integer
)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare
  v_attempt public.course_quiz_attempts%rowtype;
  v_options jsonb;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if p_selected_option is null or p_selected_option < 0 or p_selected_option > 5 then
    raise exception 'Invalid answer option';
  end if;
  select * into v_attempt from public.course_quiz_attempts a
  where a.id = p_attempt_id and a.student_id = (select auth.uid()) for update;
  if not found then raise exception 'Quiz attempt not found'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'This quiz attempt is already closed'; end if;
  if now() >= v_attempt.expires_at then raise exception 'The quiz time has expired'; end if;
  select x.options into v_options from public.course_quiz_questions x
  where x.id = p_question_id and x.quiz_id = v_attempt.quiz_id;
  if not found or p_selected_option >= jsonb_array_length(v_options) then
    raise exception 'Question or answer option is invalid';
  end if;
  update public.course_quiz_attempts
  set answers = coalesce(answers, '{}'::jsonb) || jsonb_build_object(p_question_id::text, p_selected_option)
  where id = p_attempt_id;
  return true;
end;
$function$;

create or replace function public.submit_course_quiz(p_attempt_id uuid)
returns table(attempt_id uuid, score integer, max_score integer, percentage numeric)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_attempt public.course_quiz_attempts%rowtype;
  v_score integer;
  v_max integer;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  select * into v_attempt from public.course_quiz_attempts a
  where a.id = p_attempt_id and a.student_id = (select auth.uid()) for update;
  if not found then raise exception 'Quiz attempt not found'; end if;
  if v_attempt.status = 'submitted' then
    return query select v_attempt.id, v_attempt.score, v_attempt.max_score,
      case when v_attempt.max_score = 0 then 0::numeric
      else round((v_attempt.score::numeric / v_attempt.max_score::numeric) * 100, 2) end;
    return;
  end if;
  if v_attempt.status <> 'in_progress' then raise exception 'This quiz attempt is not active'; end if;
  select coalesce(sum(case
    when (v_attempt.answers->>x.id::text) ~ '^[0-5]$'
      and (v_attempt.answers->>x.id::text)::integer = x.correct_option
    then x.points else 0 end), 0)::integer,
    coalesce(sum(x.points), 0)::integer
  into v_score, v_max
  from public.course_quiz_questions x where x.quiz_id = v_attempt.quiz_id;
  update public.course_quiz_attempts
  set score = v_score, max_score = v_max, status = 'submitted', submitted_at = now()
  where id = p_attempt_id;
  return query select p_attempt_id, v_score, v_max,
    case when v_max = 0 then 0::numeric
    else round((v_score::numeric / v_max::numeric) * 100, 2) end;
end;
$function$;

revoke all on function public.start_course_quiz(uuid) from public, anon;
revoke all on function public.save_course_quiz_answer(uuid, uuid, integer) from public, anon;
revoke all on function public.submit_course_quiz(uuid) from public, anon;
grant execute on function public.start_course_quiz(uuid) to authenticated;
grant execute on function public.save_course_quiz_answer(uuid, uuid, integer) to authenticated;
grant execute on function public.submit_course_quiz(uuid) to authenticated;
revoke execute on function public.submit_course_quiz(uuid, jsonb) from public, anon, authenticated;


-- Special Challenge leaderboard is available only to signed-in users and
-- only for published challenges (or to a platform admin reviewing a draft).
create or replace function public.get_special_challenge_leaderboard(p_challenge_id uuid)
returns table(rank bigint, student_name text, points_earned numeric, score_percent numeric, duration_seconds integer)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if not exists (
    select 1 from public.special_challenges c
    where c.id = p_challenge_id and (c.published = true or public.is_platform_admin())
  ) then
    raise exception 'Challenge leaderboard is not available';
  end if;
  return query
  select row_number() over(order by a.points_earned desc,a.duration_seconds asc,a.submitted_at asc)::bigint,
         coalesce(nullif(p.full_name,''),'ScholarStep Student')::text,
         a.points_earned,a.score_percent,a.duration_seconds
  from public.special_challenge_attempts a
  join public.profiles p on p.id=a.user_id
  where a.challenge_id=p_challenge_id and a.status='submitted'
  order by a.points_earned desc,a.duration_seconds asc,a.submitted_at asc
  limit 100;
end;
$function$;
revoke all on function public.get_special_challenge_leaderboard(uuid) from public, anon;
grant execute on function public.get_special_challenge_leaderboard(uuid) to authenticated;
