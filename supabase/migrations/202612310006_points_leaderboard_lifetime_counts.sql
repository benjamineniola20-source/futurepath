create or replace function public.get_scholarstep_points_leaderboard(p_scope text default 'overall')
returns table(
  rank bigint,
  student_name text,
  points numeric,
  weekly_points numeric,
  weekly_challenges_completed bigint,
  grand_finals_completed bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_scope not in ('weekly','overall') then raise exception 'Invalid leaderboard scope'; end if;
  return query
  with eligible as (
    select
      a.user_id,
      coalesce(sum(a.points_earned) filter (
        where p_scope = 'overall'
           or (c.challenge_type = 'weekly'
               and a.submitted_at >= date_trunc('week', now())
               and a.submitted_at < date_trunc('week', now()) + interval '1 week')
      ),0)::numeric as scoped_points,
      coalesce(sum(a.points_earned) filter (
        where c.challenge_type = 'weekly'
          and a.submitted_at >= date_trunc('week', now())
          and a.submitted_at < date_trunc('week', now()) + interval '1 week'
      ),0)::numeric as weekly_points,
      count(*) filter (where c.challenge_type = 'weekly')::bigint as weekly_count,
      count(*) filter (where c.challenge_type = 'grand_mock')::bigint as grand_count,
      coalesce(sum(a.duration_seconds),0)::bigint as total_seconds
    from public.special_challenge_attempts a
    join public.special_challenges c on c.id = a.challenge_id
    join public.profiles p on p.id = a.user_id
    where a.status = 'submitted'
      and p.role = 'student'
      and c.challenge_type in ('weekly','grand_mock')
    group by a.user_id
  ), ranked as (
    select
      row_number() over(order by e.scoped_points desc, e.total_seconds asc, p.full_name asc)::bigint as position,
      coalesce(nullif(p.full_name,''),'ScholarStep Student')::text as display_name,
      e.scoped_points, e.weekly_points, e.weekly_count, e.grand_count
    from eligible e
    join public.profiles p on p.id = e.user_id
    where e.scoped_points > 0
  )
  select r.position, r.display_name, r.scoped_points, r.weekly_points, r.weekly_count, r.grand_count
  from ranked r order by r.position limit 100;
end;
$$;
