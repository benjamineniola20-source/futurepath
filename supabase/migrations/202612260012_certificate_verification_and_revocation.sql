alter table public.student_certificates
 add column if not exists revoked_at timestamptz,
 add column if not exists revoked_by uuid,
 add column if not exists revocation_reason text;

create or replace function public.admin_revoke_student_certificate(p_certificate_id uuid,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or not public.is_platform_admin() then raise exception 'Administrator access required'; end if;
 update public.student_certificates
 set revoked_at=coalesce(revoked_at,now()), revoked_by=auth.uid(),
     revocation_reason=left(trim(coalesce(p_reason,'')),500)
 where id=p_certificate_id;
 if not found then raise exception 'Certificate not found'; end if;
end; $$;

create or replace function public.verify_student_certificate(p_verification_code uuid)
returns table(is_valid boolean,certificate_number text,student_name text,scholarstep_id text,challenge_title text,score_percent numeric,issued_at timestamptz,revoked_at timestamptz,revocation_reason text)
language sql stable security definer set search_path=public as $$
 select (c.revoked_at is null),c.certificate_number,c.student_name,c.scholarstep_id,
        c.challenge_title,c.score_percent,c.issued_at,c.revoked_at,c.revocation_reason
 from public.student_certificates c where c.verification_code=p_verification_code limit 1;
$$;
revoke all on function public.admin_revoke_student_certificate(uuid,text) from public,anon;
grant execute on function public.admin_revoke_student_certificate(uuid,text) to authenticated;
revoke all on function public.verify_student_certificate(uuid) from public;
grant execute on function public.verify_student_certificate(uuid) to anon,authenticated;
