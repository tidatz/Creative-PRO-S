create table cp_private.terms_log(
 member uuid references auth.users on delete cascade,
 version text not null, accepted_at timestamptz not null default now(),
 primary key(member,version));
revoke all on cp_private.terms_log from public,anon,authenticated;
do $migration$
declare src text:=pg_get_functiondef('public.cp_app(text,jsonb)'::regprocedure);
needle text:='insert into cp_private.members(id,name)';
begin
 if strpos(src,needle)=0 then raise exception 'Unexpected cp_app'; end if;
 execute replace(src,needle,$patch$
 if data->>'terms' is distinct from '2026-12-24' then raise exception 'terms_required'; end if;
 insert into cp_private.terms_log(member,version) values(auth.uid(),'2026-12-24') on conflict do nothing;
 insert into cp_private.members(id,name)$patch$);
end $migration$;
