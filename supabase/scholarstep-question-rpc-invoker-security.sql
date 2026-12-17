-- These read only published question text/options and are covered by the
-- published-question RLS policy. They do not need elevated SECURITY DEFINER access.
alter function public.get_practice_questions(text, integer, text) security invoker;
alter function public.get_random_questions(uuid, integer, text, integer) security invoker;
