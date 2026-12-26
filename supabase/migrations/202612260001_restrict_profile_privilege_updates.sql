-- Prevent users from changing their own identity, role, or audit timestamps.
-- RLS still limits editable profile fields to the authenticated user's own row.
begin;
revoke update (id, role, created_at, updated_at) on table public.profiles from authenticated;
commit;
