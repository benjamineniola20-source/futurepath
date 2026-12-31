-- Preserve access to completed weekly challenge leaderboards even after they are unpublished.
create or replace function public.get_special_challenge_leaderboard(p_challenge_id uuid)
returns table(rank bigint,student_name text,points_earned numeric,score_percent numeric,duration_seconds integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if not exists (
    select 1 from public.special_challenges c
     where c.id=p_challenge_id
       and (c.published=true or c.ends_at<=now() or public.is_platform_admin())
  ) then raise exception 'Challenge leaderboard is not available'; end if;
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
$$;
revoke all on function public.get_special_challenge_leaderboard(uuid) from public,anon;
grant execute on function public.get_special_challenge_leaderboard(uuid) to authenticated;
