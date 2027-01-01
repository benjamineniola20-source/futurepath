-- The questions table uses row-level security to expose published questions
-- to signed-in learners and all questions to admins. Restore the table-level
-- SELECT privilege required for those policies to be evaluated.
grant select on table public.questions to authenticated;
