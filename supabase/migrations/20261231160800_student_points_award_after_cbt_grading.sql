-- attempts.submitted_at defaults to now(), so award academic points after grading updates the score.
drop trigger if exists award_academic_points_after_cbt on public.attempts;

create or replace function public.award_academic_points_for_cbt()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_points integer;
begin
  if new.submitted_at is not null and new.mode in ('quiz','practice','mock') and new.total_questions>0 then
    v_points := 5 + least(greatest(coalesce(new.correct_answers,0),0),20);
    perform public.award_student_points(new.user_id,'academic',v_points,'cbt_completion',
      'cbt_attempt:' || new.id::text,
      'Completed a CBT practice session (' || coalesce(new.correct_answers,0)::text || '/' || new.total_questions::text || ' correct)');
  end if;
  return new;
end;
$$;

create trigger award_academic_points_after_cbt
  after update of correct_answers,total_questions on public.attempts
  for each row execute function public.award_academic_points_for_cbt();

revoke all on function public.award_academic_points_for_cbt() from public,anon,authenticated;
