-- Version 3.8 maintenance: apply only after backup and production approval.
begin;
create or replace function cp_private.session_status() returns text language sql stable security definer set search_path='' as $$
 select case
 when not exists(select from auth.sessions s join auth.users u on u.id=s.user_id where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid() and u.deleted_at is null and (s.not_after is null or s.not_after>now()))
 or exists(select from cp_private.access_log where sid=(auth.jwt()->>'session_id')::uuid and revoked is not null) then 'session_revoked'
 when not exists(select from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null) then 'confirm_email'
 when exists(select from cp_private.members where id=auth.uid() and blocked) then 'account_blocked'
 when coalesce(auth.jwt()->>'aal','aal1')<>'aal2' and exists(select from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified') then 'need_mfa'
 else 'ok' end
$$;
revoke all on function cp_private.session_status() from public,anon,authenticated;
commit;
