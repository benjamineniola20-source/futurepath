-- Restrict archived legacy tables that are no longer part of the live client API.
alter table public.futurepath_questions_archive_20261129 enable row level security;
alter table public.futurepath_attempt_answers_archive_20261129 enable row level security;
revoke all on table public.futurepath_questions_archive_20261129, public.futurepath_attempt_answers_archive_20261129 from anon, authenticated;
