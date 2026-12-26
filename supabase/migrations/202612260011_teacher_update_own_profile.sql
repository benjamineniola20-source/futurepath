create or replace function public.teacher_update_own_profile(
 p_display_name text,
 p_phone text,
 p_teaching_area text,
 p_expertise text[],
 p_qualification text,
 p_bio text
)
returns public.teacher_profiles
language plpgsql
security definer
set search_path=public
as $$
declare v_user uuid := auth.uid(); v_row public.teacher_profiles;
begin
 if v_user is null then raise exception 'Sign in required'; end if;
 update public.teacher_profiles
 set display_name=left(trim(coalesce(p_display_name,'')),100),
     phone=left(trim(coalesce(p_phone,'')),40),
     teaching_area=left(trim(coalesce(p_teaching_area,'')),100),
     expertise=coalesce((select array_agg(left(trim(x),80)) from unnest(coalesce(p_expertise,'{}'::text[])) x where trim(x)<>''),'{}'::text[]),
     qualification=left(trim(coalesce(p_qualification,'')),200),
     bio=left(trim(coalesce(p_bio,'')),1200),
     updated_at=now()
 where user_id=v_user and application_status='approved'
 returning * into v_row;
 if not found then raise exception 'Only an approved teacher can edit this profile'; end if;
 if v_row.display_name='' or v_row.teaching_area='' or cardinality(v_row.expertise)=0 then
   raise exception 'Display name, teaching area and at least one subject are required';
 end if;
 return v_row;
end;
$$;
revoke all on function public.teacher_update_own_profile(text,text,text,text[],text,text) from public,anon;
grant execute on function public.teacher_update_own_profile(text,text,text,text[],text,text) to authenticated;
