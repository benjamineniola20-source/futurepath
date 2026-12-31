-- Avoid referencing OLD during INSERT trigger execution and include competition activity.
create or replace function public.award_academic_points_for_lesson()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op='INSERT' then
    if new.completed_at is not null then
      perform public.award_student_points(new.student_id,'academic',3,'lesson_completion',
        'lesson_completed:' || new.lesson_id::text,'Completed a course lesson');
    end if;
  elsif old.completed_at is null and new.completed_at is not null then
    perform public.award_student_points(new.student_id,'academic',3,'lesson_completion',
      'lesson_completed:' || new.lesson_id::text,'Completed a course lesson');
  end if;
  return new;
end;
$$;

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
  select coalesce(jsonb_agg(x.row_data order by x.activity_at desc),'[]'::jsonb) into v_activity
    from (
      select jsonb_build_object('category',l.category,'points',l.points,'activity_type',l.activity_type,
        'description',l.description,'created_at',l.created_at) as row_data,l.created_at as activity_at
      from public.student_points_ledger l where l.student_id=v_user
      union all
      select jsonb_build_object('category','competition','points',a.points_earned,
        'activity_type','challenge_completion',
        'description',case when c.challenge_type='grand_mock' then 'Completed a Grand Final' else 'Completed a Weekly Challenge' end,
        'created_at',a.submitted_at) as row_data,a.submitted_at as activity_at
      from public.special_challenge_attempts a join public.special_challenges c on c.id=a.challenge_id
      where a.user_id=v_user and a.status='submitted' and a.points_earned>0
      order by activity_at desc limit 15
    ) x;
  return jsonb_build_object('academic_points',v_academic,'general_points',v_general,
    'competition_points',v_competition,'weekly_competition_points',v_weekly_competition,
    'lifetime_points',v_academic+v_general+v_competition,'activity',v_activity);
end;
$$;
revoke all on function public.get_student_points_summary() from public,anon;
grant execute on function public.get_student_points_summary() to authenticated;
