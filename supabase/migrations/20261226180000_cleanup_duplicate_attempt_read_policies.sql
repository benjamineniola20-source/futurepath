-- Remove duplicate read policies; the original owner/admin policies remain unchanged.
drop policy if exists "own attempts read" on public.attempts;
drop policy if exists "own answers read" on public.attempt_answers;
