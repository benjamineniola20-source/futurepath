alter table public.special_challenges
  add column if not exists challenge_type text not null default 'weekly',
  add column if not exists certificate_enabled boolean not null default false,
  add column if not exists certificate_min_score numeric(5,2) not null default 50;
alter table public.special_challenges
  drop constraint if exists special_challenges_challenge_type_check;
alter table public.special_challenges
  add constraint special_challenges_challenge_type_check check (challenge_type in ('weekly','grand_mock'));
alter table public.special_challenges
  drop constraint if exists special_challenges_certificate_min_score_check;
alter table public.special_challenges
  add constraint special_challenges_certificate_min_score_check check (certificate_min_score between 0 and 100);

create table if not exists public.student_certificates (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 challenge_id uuid not null references public.special_challenges(id) on delete restrict,
 attempt_id uuid not null unique references public.special_challenge_attempts(id) on delete restrict,
 certificate_number text not null unique,
 verification_code uuid not null unique default gen_random_uuid(),
 certificate_type text not null check(certificate_type in ('grand_mock','weekly_challenge')),
 student_name text not null,
 scholarstep_id text not null,
 challenge_title text not null,
 score_percent numeric(5,2) not null,
 correct_answers integer not null,
 total_questions integer not null,
 issued_at timestamptz not null default now()
);
create index if not exists student_certificates_user_issued_idx
 on public.student_certificates(user_id,issued_at desc);
alter table public.student_certificates enable row level security;
grant select on public.student_certificates to authenticated;
drop policy if exists "Students read own certificates" on public.student_certificates;
create policy "Students read own certificates" on public.student_certificates
 for select to authenticated using(user_id=(select auth.uid()) or public.is_platform_admin());

create or replace function public.issue_student_challenge_certificate()
returns trigger
language plpgsql
set search_path=''
as $$
declare
 v_challenge public.special_challenges%rowtype;
 v_profile public.profiles%rowtype;
 v_year text;
begin
 if old.status is distinct from 'submitted' and new.status='submitted' then
  select * into v_challenge from public.special_challenges where id=new.challenge_id;
  if found and v_challenge.certificate_enabled and coalesce(new.score_percent,0)>=v_challenge.certificate_min_score then
   select * into v_profile from public.profiles where id=new.user_id;
   v_year:=to_char(coalesce(new.submitted_at,now()) at time zone 'UTC','YYYY');
   insert into public.student_certificates(
    user_id,challenge_id,attempt_id,certificate_number,certificate_type,
    student_name,scholarstep_id,challenge_title,score_percent,correct_answers,total_questions
   ) values (
    new.user_id,new.challenge_id,new.id,
    'SS-CERT-'||v_year||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
    case when v_challenge.challenge_type='grand_mock' then 'grand_mock' else 'weekly_challenge' end,
    coalesce(nullif(v_profile.full_name,''),'ScholarStep Student'),
    coalesce(v_profile.scholarstep_id,''),
    v_challenge.title,new.score_percent,coalesce(new.correct_answers,0),coalesce(new.total_questions,0)
   ) on conflict (attempt_id) do nothing;
  end if;
 end if;
 return new;
end;
$$;
drop trigger if exists issue_student_challenge_certificate_after_submit on public.special_challenge_attempts;
create trigger issue_student_challenge_certificate_after_submit
 after update of status on public.special_challenge_attempts
 for each row execute function public.issue_student_challenge_certificate();
