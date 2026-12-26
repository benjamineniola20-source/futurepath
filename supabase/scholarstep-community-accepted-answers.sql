-- Let discussion authors mark one published reply as the accepted answer.
begin;
alter table public.community_posts
  add column if not exists accepted_comment_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'community_posts_accepted_comment_id_fkey'
      and conrelid = 'public.community_posts'::regclass
  ) then
    alter table public.community_posts
      add constraint community_posts_accepted_comment_id_fkey
      foreign key (accepted_comment_id)
      references public.community_comments(id)
      on delete set null;
  end if;
end $$;

create or replace function public.set_community_accepted_answer(
  p_post_id uuid,
  p_comment_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner
  from public.community_posts
  where id = p_post_id;

  if v_owner is null then
    raise exception 'Discussion not found';
  end if;

  if v_owner <> (select auth.uid()) then
    raise exception 'Only the discussion author can choose its accepted answer';
  end if;

  if p_comment_id is not null and not exists (
    select 1
    from public.community_comments
    where id = p_comment_id
      and post_id = p_post_id
      and published = true
  ) then
    raise exception 'The selected reply does not belong to this discussion';
  end if;

  update public.community_posts
  set accepted_comment_id = p_comment_id,
      updated_at = now()
  where id = p_post_id
    and user_id = (select auth.uid());
end;
$$;

revoke all on function public.set_community_accepted_answer(uuid, uuid) from public, anon;
grant execute on function public.set_community_accepted_answer(uuid, uuid) to authenticated;
commit;
