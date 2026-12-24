begin;
create schema cp_private;
revoke all on schema cp_private from public,anon,authenticated;
create table cp_private.owners(email text primary key);
create table cp_private.members(
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 2 and 60),
 expires timestamptz, admin boolean not null default false);
create table cp_private.payments(
 id bigint generated always as identity primary key,
 member uuid not null references cp_private.members,
 ref text unique, request_id uuid unique default gen_random_uuid(),
 method text not null, amount integer default 2000 check(amount=2000),
 sent timestamptz default now(), status text default 'Inasubiri',
 reviewer uuid, reviewed timestamptz);

create unique index cp_once on cp_private.payments(member) where status='Inasubiri';
create table cp_private.sessions(
 id bigint generated always as identity primary key,
 title text not null check(length(trim(title)) between 3 and 110),
 starts timestamptz not null, url text not null check(url ~ '^https://[^[:space:]]+$'),
 replay boolean not null default false);
create table cp_private.gateway(singleton boolean primary key default true check(singleton), digest bytea not null);
create table public.cp_messages(
 id bigint generated always as identity primary key,
 sender uuid not null references cp_private.members,
 name text not null, body text not null check(length(trim(body)) between 1 and 1000),
 sent timestamptz not null default clock_timestamp());
create index cp_sender on public.cp_messages(sender,sent desc);
alter table public.cp_messages enable row level security;
revoke all on public.cp_messages from anon,authenticated,public;
grant select on public.cp_messages to authenticated;
create function public.cp_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from cp_private.members m join auth.users u on u.id=m.id where m.id=auth.uid() and u.deleted_at is null and u.email_confirmed_at is not null and (m.expires>now() or (m.admin and exists(select 1 from cp_private.owners o where o.email=lower(u.email)))))
$$;
revoke all on function public.cp_active() from public,anon;
grant execute on function public.cp_active() to authenticated;
create policy cp_paid on public.cp_messages for select to authenticated using ((select public.cp_active()));
alter publication supabase_realtime add table public.cp_messages;
create function public.cp_app(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare uid uuid:=auth.uid(); me cp_private.members; pay cp_private.payments;
dest text; allowed boolean;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'confirm_email'; end if;
 select * into me from cp_private.members where id=uid;
 if op='join' then
 insert into cp_private.members(id,name) values(uid,trim(data->>'name')) on conflict do nothing;
 select * into me from cp_private.members where id=uid;
 end if;
 if me.id is null then return '{"join":true}'; end if;
 if exists(select 1 from cp_private.owners) then
  select exists(select 1 from auth.users u join cp_private.owners o on o.email=lower(u.email) where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null) into me.admin;
  update cp_private.members set admin=me.admin where id=uid and admin is distinct from me.admin;
 end if;
 allowed:=public.cp_active();

 if op='send' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.members where id=uid for update;
 if exists(select 1 from public.cp_messages where sender=uid and sent>clock_timestamp()-interval '1 second') then raise exception 'slow'; end if;
 insert into public.cp_messages(sender,name,body) values(uid,me.name,trim(data->>'body'));
 return 'true';
 elsif op='rename' then
 update cp_private.members set name=trim(data->>'name') where id=uid returning * into me;
 elsif op in ('publish','remove','moderate') then
 if not me.admin then raise exception 'forbidden'; end if;
 if op='publish' then
 if data ? 'id' then
 update cp_private.sessions set title=data->>'title',starts=(data->>'starts')::timestamptz,url=data->>'url',replay=(data->>'replay')::boolean where id=(data->>'id')::bigint;
 else
 insert into cp_private.sessions(title,starts,url,replay) values(data->>'title',(data->>'starts')::timestamptz,data->>'url',(data->>'replay')::boolean);
 end if;
 elsif op='moderate' then delete from public.cp_messages where id=(data->>'id')::bigint;
 else delete from cp_private.sessions where id=(data->>'id')::bigint; end if;
 end if;
 return jsonb_build_object('me',to_jsonb(me),'active',allowed,
 'members',case when me.admin then (select jsonb_agg(m order by m.name) from cp_private.members m) end,
 'payments',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('name',m.name) order by p.sent desc) from cp_private.payments p join cp_private.members m on m.id=p.member where p.member=uid or me.admin),
 'sessions',(select jsonb_agg(case when allowed then to_jsonb(s) else to_jsonb(s)-'url' end order by s.starts desc) from cp_private.sessions s));
end $$;
revoke all on function public.cp_app(text,jsonb) from public,anon;
grant execute on function public.cp_app(text,jsonb) to authenticated;

create function public.cp_gateway(token text,action text,who uuid default null,request uuid default null,reference text default null,result text default null)
returns jsonb language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare p cp_private.payments;
begin
 if not exists(select 1 from cp_private.gateway where digest=sha256(convert_to(token,'UTF8'))) then raise exception 'forbidden'; end if;
 if action='reserve' then
 perform 1 from cp_private.members where id=who for update;
 if not found then raise exception 'member'; end if;
 select * into p from cp_private.payments where member=who and status='Inasubiri' for update;
 if p.id is null then
 if exists(select 1 from cp_private.payments where member=who and sent>now()-interval '1 minute') or (select count(*) from cp_private.payments where member=who and sent>now()-interval '1 hour')>=5 then raise exception 'slow';end if;
 insert into cp_private.payments(member,method) values(who,'Snippe') returning * into p;
 end if;
 elsif action='bind' then
 update cp_private.payments set ref=reference where request_id=request and member=who and ref is null and status='Inasubiri' returning * into p;
 if not found then select * into p from cp_private.payments where request_id=request and ref=reference and member=who;end if;
 elsif action='lookup' then
 select * into p from cp_private.payments where ref=reference and (who is null or member=who);
 elsif action='cancel' then
 update cp_private.payments set status='Imekataliwa' where member=who and request_id=request and ref is null returning * into p;
 elsif action='settle' then
 select * into p from cp_private.payments where ref=reference for update;
 if p.id is not null and p.status='Inasubiri' and result in ('completed','expired','failed') then
 if result='completed' then
 update cp_private.members set expires=greatest(now(),expires)+interval '1 month' where id=p.member;
 end if;
 update cp_private.payments set status=case when result='completed' then 'Imethibitishwa' else 'Imekataliwa' end,reviewed=now() where id=p.id returning * into p;
 end if;
 end if;
 if p.id is null then raise exception 'missing';end if;
 return to_jsonb(p);
end $$;
revoke all on function public.cp_gateway(text,text,uuid,uuid,text,text) from public,authenticated;
grant execute on function public.cp_gateway(text,text,uuid,uuid,text,text) to anon;
commit;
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

create table cp_private.delegates(member uuid primary key references cp_private.members on delete cascade, granted_by uuid not null, granted_at timestamptz default now());
create table cp_private.role_events(actor uuid,target uuid,action text,at_time timestamptz default now());
alter table cp_private.sessions alter column url drop not null,
 add column video text, add column cover text, add column series text, add column part integer,
 add constraint de_source check ((url is not null) <> (video is not null) and (video is null or (replay and video ~ '^[a-f0-9-]{36}[.](mp4|webm)$'))),
 add constraint de_cover check (cover is null or cover ~ '^[a-f0-9-]{36}[.](jpg|png|webp)$'),
 add constraint de_series check ((series is null and part is null) or (series is not null and length(series) between 1 and 90 and part is not null and part between 1 and 9999));
create unique index de_sequence on cp_private.sessions(lower(series),part);
create function cp_private.is_admin(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u join cp_private.members m on m.id=u.id where u.id=who and u.deleted_at is null and u.email_confirmed_at is not null and
 (exists(select from cp_private.owners where email=lower(u.email)) or exists(select from cp_private.delegates where member=u.id)))
$$;
create or replace function public.cp_active() returns boolean language sql stable security definer set search_path='' as $$
 select cp_private.is_admin(auth.uid()) or exists(select from cp_private.members m join auth.users u on u.id=m.id where m.id=auth.uid() and u.deleted_at is null and u.email_confirmed_at is not null and m.expires>now())
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('de-recordings','de-recordings',false,52428800,array['video/mp4','video/webm','image/jpeg','image/png','image/webp']);
create function public.de_file(action text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select case when action='upload' then cp_private.is_admin(auth.uid()) and path ~ '^[a-f0-9-]{36}[.](mp4|webm|jpg|png|webp)$'
 when action='read' then cp_private.is_admin(auth.uid()) or (public.cp_active() and exists(select from cp_private.sessions where video=path or cover=path))
 when action='clean' then cp_private.is_admin(auth.uid()) and not exists(select from cp_private.sessions where video=path or cover=path) else false end
$$;
revoke all on function public.de_file(text,text) from public,anon;
grant execute on function public.de_file(text,text) to authenticated;
create policy de_insert on storage.objects for insert to authenticated with check(bucket_id='de-recordings' and public.de_file('upload',name));
create policy de_read on storage.objects for select to authenticated using(bucket_id='de-recordings' and public.de_file('read',name));
create policy de_clean on storage.objects for delete to authenticated using(bucket_id='de-recordings' and public.de_file('clean',name));
create or replace function public.cp_app(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare uid uuid:=auth.uid(); me cp_private.members; pay cp_private.payments;
dest text; allowed boolean;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'confirm_email'; end if;
 select * into me from cp_private.members where id=uid;
 if op='join' then
 if data->>'terms' is distinct from '2026-12-24' then raise exception 'terms_required'; end if;
 insert into cp_private.terms_log(member,version) values(uid,'2026-12-24') on conflict do nothing;
 insert into cp_private.members(id,name) values(uid,trim(data->>'name')) on conflict do nothing;
 select * into me from cp_private.members where id=uid;
 end if;
 if me.id is null then return '{"join":true}'; end if;
 me.admin:=cp_private.is_admin(uid);
 update cp_private.members set admin=me.admin where id=uid and admin is distinct from me.admin;
 if op in ('grant_admin','revoke_admin') then
 if not me.admin or uid=(data->>'target')::uuid then raise exception 'forbidden'; end if;
 perform 1 from cp_private.members m join auth.users u on u.id=m.id where m.id=(data->>'target')::uuid and u.email_confirmed_at is not null and u.deleted_at is null and not exists(select from cp_private.owners where email=lower(u.email)) for update of m;
 if not found then raise exception 'forbidden'; end if;
 if op='grant_admin' then
 insert into cp_private.delegates(member,granted_by) values((data->>'target')::uuid,uid) on conflict do nothing;
 else delete from cp_private.delegates where member=(data->>'target')::uuid; end if;
 update cp_private.members set admin=(op='grant_admin') where id=(data->>'target')::uuid;
 insert into cp_private.role_events(actor,target,action) values(uid,(data->>'target')::uuid,op);
 end if;
 allowed:=public.cp_active();

 if op='send' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.members where id=uid for update;
 if exists(select 1 from public.cp_messages where sender=uid and sent>clock_timestamp()-interval '1 second') then raise exception 'slow'; end if;
 insert into public.cp_messages(sender,name,body) values(uid,me.name,trim(data->>'body'));
 return 'true';
 elsif op='rename' then
 update cp_private.members set name=trim(data->>'name') where id=uid returning * into me;
 elsif op in ('publish','remove','moderate') then
 if not me.admin then raise exception 'forbidden'; end if;
 if op='publish' then
 if not (data ? 'video') and data ? 'id' and exists(select from cp_private.sessions where id=(data->>'id')::bigint and (video is not null or series is not null or cover is not null)) then raise exception 'update_app'; end if;
 if exists(select from (values (data->>'video'),(data->>'cover')) v(path) where path is not null and not exists(select from storage.objects o where o.bucket_id='de-recordings' and o.name=path)) then raise exception 'missing_file'; end if;
 if data ? 'id' then
 update cp_private.sessions set title=data->>'title',starts=(data->>'starts')::timestamptz,url=data->>'url',replay=(data->>'replay')::boolean,video=data->>'video',cover=data->>'cover',series=nullif(trim(data->>'series'),''),part=(data->>'part')::int where id=(data->>'id')::bigint;
 if not found then raise exception 'missing_session'; end if;
 else
 insert into cp_private.sessions(title,starts,url,replay,video,cover,series,part) values(data->>'title',(data->>'starts')::timestamptz,data->>'url',(data->>'replay')::boolean,data->>'video',data->>'cover',nullif(trim(data->>'series'),''),(data->>'part')::int);
 end if;
 elsif op='moderate' then delete from public.cp_messages where id=(data->>'id')::bigint;
 else delete from cp_private.sessions where id=(data->>'id')::bigint; end if;
 end if;
 return jsonb_build_object('me',to_jsonb(me),'active',allowed,
 'members',case when me.admin then (select jsonb_agg(to_jsonb(m)||jsonb_build_object('admin',cp_private.is_admin(m.id),'owner',exists(select from cp_private.owners o join auth.users u on lower(u.email)=o.email where u.id=m.id)) order by m.name) from cp_private.members m) end,
 'payments',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('name',m.name) order by p.sent desc) from cp_private.payments p join cp_private.members m on m.id=p.member where p.member=uid or me.admin),
 'sessions',(select jsonb_agg(case when allowed then to_jsonb(s) else to_jsonb(s)-'url'-'video'-'cover' end order by s.starts desc) from cp_private.sessions s));
end $$;

alter table cp_private.sessions add column instructor text check(length(instructor) between 1 and 90);
create table cp_private.viewing(
 member uuid references cp_private.members on delete cascade,
 lesson bigint references cp_private.sessions on delete cascade,
 seconds integer not null check(seconds between 0 and 604800),
 duration integer not null check(duration between seconds and 604800),
 done boolean not null,
 touched timestamptz not null default now(),primary key(member,lesson));
create index de_viewing_lesson on cp_private.viewing(lesson);
revoke all on cp_private.viewing from public,anon,authenticated;
create function cp_private.reset_viewing() returns trigger language plpgsql set search_path='' as $$
begin
 if old.video is distinct from new.video or old.url is distinct from new.url or old.replay is distinct from new.replay then
 delete from cp_private.viewing where lesson=new.id;
 end if;
 return new;
end $$;
create trigger de_reset after update on cp_private.sessions for each row execute function cp_private.reset_viewing();
create or replace function public.cp_app(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare uid uuid:=auth.uid(); me cp_private.members; pay cp_private.payments;
dest text; allowed boolean;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'confirm_email'; end if;
 select * into me from cp_private.members where id=uid;
 if op='join' then
 if data->>'terms' is distinct from '2026-12-24' then raise exception 'terms_required'; end if;
 insert into cp_private.terms_log(member,version) values(uid,'2026-12-24') on conflict do nothing;
 insert into cp_private.members(id,name) values(uid,trim(data->>'name')) on conflict do nothing;
 select * into me from cp_private.members where id=uid;
 end if;
 if me.id is null then return '{"join":true}'; end if;
 me.admin:=cp_private.is_admin(uid);
 update cp_private.members set admin=me.admin where id=uid and admin is distinct from me.admin;
 if op in ('grant_admin','revoke_admin') then
 if not me.admin or uid=(data->>'target')::uuid then raise exception 'forbidden'; end if;
 perform 1 from cp_private.members m join auth.users u on u.id=m.id where m.id=(data->>'target')::uuid and u.email_confirmed_at is not null and u.deleted_at is null and not exists(select from cp_private.owners where email=lower(u.email)) for update of m;
 if not found then raise exception 'forbidden'; end if;
 if op='grant_admin' then
 insert into cp_private.delegates(member,granted_by) values((data->>'target')::uuid,uid) on conflict do nothing;
 else delete from cp_private.delegates where member=(data->>'target')::uuid; end if;
 update cp_private.members set admin=(op='grant_admin') where id=(data->>'target')::uuid;
 insert into cp_private.role_events(actor,target,action) values(uid,(data->>'target')::uuid,op);
 end if;
 allowed:=public.cp_active();
 if op='progress' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.sessions where id=(data->>'lesson')::bigint and replay and coalesce(video,url)=data->>'source' for share;
 if not found then raise exception 'missing_session'; end if;
 insert into cp_private.viewing as v(member,lesson,seconds,duration,done)
 values(uid,(data->>'lesson')::bigint,(data->>'seconds')::int,(data->>'duration')::int,(data->>'done')::boolean)
 on conflict(member,lesson) do update set seconds=excluded.seconds,duration=excluded.duration,done=excluded.done or v.done,touched=clock_timestamp();
 return 'true';
 end if;

 if op='send' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.members where id=uid for update;
 if exists(select 1 from public.cp_messages where sender=uid and sent>clock_timestamp()-interval '1 second') then raise exception 'slow'; end if;
 insert into public.cp_messages(sender,name,body) values(uid,me.name,trim(data->>'body'));
 return 'true';
 elsif op='rename' then
 update cp_private.members set name=trim(data->>'name') where id=uid returning * into me;
 elsif op in ('publish','remove','moderate') then
 if not me.admin then raise exception 'forbidden'; end if;
 if op='publish' then
 if not (data ? 'video') and data ? 'id' and exists(select from cp_private.sessions where id=(data->>'id')::bigint and (video is not null or series is not null or cover is not null)) then raise exception 'update_app'; end if;
 if exists(select from (values (data->>'video'),(data->>'cover')) v(path) where path is not null and not exists(select from storage.objects o where o.bucket_id='de-recordings' and o.name=path)) then raise exception 'missing_file'; end if;
 if data ? 'id' then
 update cp_private.sessions set instructor=case when data ? 'instructor' then nullif(trim(data->>'instructor'),'') else instructor end,title=data->>'title',starts=(data->>'starts')::timestamptz,url=data->>'url',replay=(data->>'replay')::boolean,video=data->>'video',cover=data->>'cover',series=nullif(trim(data->>'series'),''),part=(data->>'part')::int where id=(data->>'id')::bigint;
 if not found then raise exception 'missing_session'; end if;
 else
 insert into cp_private.sessions(instructor,title,starts,url,replay,video,cover,series,part) values(nullif(trim(data->>'instructor'),''),data->>'title',(data->>'starts')::timestamptz,data->>'url',(data->>'replay')::boolean,data->>'video',data->>'cover',nullif(trim(data->>'series'),''),(data->>'part')::int);
 end if;
 elsif op='moderate' then delete from public.cp_messages where id=(data->>'id')::bigint;
 else delete from cp_private.sessions where id=(data->>'id')::bigint; end if;
 end if;
 return jsonb_build_object('me',to_jsonb(me),'active',allowed,
 'members',case when me.admin then (select jsonb_agg(to_jsonb(m)||jsonb_build_object('admin',cp_private.is_admin(m.id),'owner',exists(select from cp_private.owners o join auth.users u on lower(u.email)=o.email where u.id=m.id)) order by m.name) from cp_private.members m) end,
 'payments',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('name',m.name) order by p.sent desc) from cp_private.payments p join cp_private.members m on m.id=p.member where p.member=uid or me.admin),
 'viewing',coalesce((select jsonb_object_agg(lesson,to_jsonb(v)-'member') from cp_private.viewing v where member=uid),'{}'::jsonb),
 'sessions',(select jsonb_agg(case when allowed then to_jsonb(s) else to_jsonb(s)-'url'-'video'-'cover' end order by s.starts desc) from cp_private.sessions s));
end $$;

alter table cp_private.members add column blocked boolean not null default false;
alter table cp_private.sessions add column course_cover text check(course_cover ~ '^[a-f0-9-]{36}[.](jpg|png|webp)$'),add column unit text not null default 'part' check(unit in ('part','day'));
create table cp_private.submissions(actor uuid references cp_private.members on delete cascade, batch uuid, primary key(actor,batch));
alter table cp_private.payments alter column member drop not null;
create function cp_private.guard_payment() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select from cp_private.members where id=new.member and not blocked) then raise exception 'blocked'; end if;
 return new;
end $$;
create trigger cp_member_only before insert on cp_private.payments for each row execute function cp_private.guard_payment();
create or replace function cp_private.is_admin(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u join cp_private.members m on m.id=u.id where u.id=who and u.deleted_at is null and u.email_confirmed_at is not null and
 (exists(select from cp_private.owners where email=lower(u.email)) or exists(select from cp_private.delegates where member=u.id)))
$$;
create or replace function public.cp_active() returns boolean language sql stable security definer set search_path='' as $$
 select cp_private.is_admin(auth.uid()) or exists(select from cp_private.members m join auth.users u on u.id=m.id where not m.blocked and m.id=auth.uid() and u.deleted_at is null and u.email_confirmed_at is not null and m.expires>now())
$$;
create or replace function public.de_file(action text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select case when action='upload' then cp_private.is_admin(auth.uid()) and path ~ '^[a-f0-9-]{36}[.](mp4|webm|jpg|png|webp)$'
 when action='read' then cp_private.is_admin(auth.uid()) or (public.cp_active() and exists(select from cp_private.sessions where video=path or cover=path or course_cover=path))
 when action='clean' then cp_private.is_admin(auth.uid()) and not exists(select from cp_private.sessions where video=path or cover=path or course_cover=path) else false end
$$;
create or replace function public.cp_app(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare uid uuid:=auth.uid(); me cp_private.members; pay cp_private.payments;
dest text; allowed boolean; victim uuid; rowdata jsonb;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'confirm_email'; end if;
 select * into me from cp_private.members where id=uid;
 if me.blocked then raise exception 'account_blocked'; end if;
 if op='join' then
 if data->>'terms' is distinct from '2026-12-24' then raise exception 'terms_required'; end if;
 insert into cp_private.terms_log(member,version) values(uid,'2026-12-24') on conflict do nothing;
 insert into cp_private.members(id,name) values(uid,trim(data->>'name')) on conflict do nothing;
 select * into me from cp_private.members where id=uid;
 end if;
 if me.id is null then
 if exists(select from cp_private.role_events where target=uid and action='delete_member') then return '{"join":true,"returning":true}';end if;
 return '{"join":true}';end if;
 me.admin:=cp_private.is_admin(uid);
 update cp_private.members set admin=me.admin where id=uid and admin is distinct from me.admin;
 if op in ('block_member','unblock_member','delete_member') then
 victim:=(data->>'target')::uuid;
 if not me.admin or uid=victim then raise exception 'forbidden'; end if;
 perform 1 from cp_private.members where id=victim for update;
 if not found or exists(select from auth.users u join cp_private.owners o on lower(u.email)=o.email where u.id=victim) or exists(select from cp_private.delegates where member=victim) then raise exception 'forbidden'; end if;
 if op='delete_member' then
 if data->>'confirm' is distinct from left(victim::text,8) then raise exception 'confirm_delete'; end if;
 if exists(select from cp_private.payments where member=victim and status='Inasubiri') then raise exception 'pending_payment'; end if;
 update cp_private.payments set member=null where member=victim;
 delete from public.cp_messages where sender=victim;
 delete from cp_private.terms_log where member=victim;
 delete from cp_private.members where id=victim;
 else update cp_private.members set blocked=(op='block_member') where id=victim; end if;
 insert into cp_private.role_events(actor,target,action) values(uid,victim,op);
 end if;
 if op in ('grant_admin','revoke_admin') then
 if not me.admin or uid=(data->>'target')::uuid then raise exception 'forbidden'; end if;
 perform 1 from cp_private.members m join auth.users u on u.id=m.id where not m.blocked and m.id=(data->>'target')::uuid and u.email_confirmed_at is not null and u.deleted_at is null and not exists(select from cp_private.owners where email=lower(u.email)) for update of m;
 if not found then raise exception 'forbidden'; end if;
 if op='grant_admin' then
 insert into cp_private.delegates(member,granted_by) values((data->>'target')::uuid,uid) on conflict do nothing;
 else delete from cp_private.delegates where member=(data->>'target')::uuid; end if;
 update cp_private.members set admin=(op='grant_admin') where id=(data->>'target')::uuid;
 insert into cp_private.role_events(actor,target,action) values(uid,(data->>'target')::uuid,op);
 end if;
 allowed:=public.cp_active();
 if op='progress' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.sessions where id=(data->>'lesson')::bigint and replay and coalesce(video,url)=data->>'source' for share;
 if not found then raise exception 'missing_session'; end if;
 insert into cp_private.viewing as v(member,lesson,seconds,duration,done)
 values(uid,(data->>'lesson')::bigint,(data->>'seconds')::int,(data->>'duration')::int,(data->>'done')::boolean)
 on conflict(member,lesson) do update set seconds=excluded.seconds,duration=excluded.duration,done=excluded.done or v.done,touched=clock_timestamp();
 return 'true';
 end if;

 if op='publish_many' then
 if not me.admin then raise exception 'forbidden'; end if;
 if coalesce(jsonb_array_length(data->'lessons'),0) not between 1 and 30 then raise exception 'invalid_batch'; end if;
 insert into cp_private.submissions values(uid,(data->>'batch')::uuid) on conflict do nothing;
 if found then
 for rowdata in select value from jsonb_array_elements(data->'lessons') loop
 perform public.cp_app('publish',rowdata);
 end loop;
 end if;
 elsif op='send' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.members where id=uid for update;
 if exists(select 1 from public.cp_messages where sender=uid and sent>clock_timestamp()-interval '1 second') then raise exception 'slow'; end if;
 insert into public.cp_messages(sender,name,body) values(uid,me.name,trim(data->>'body'));
 return 'true';
 elsif op='rename' then
 update cp_private.members set name=trim(data->>'name') where id=uid returning * into me;
 elsif op in ('publish','remove','moderate') then
 if not me.admin then raise exception 'forbidden'; end if;
 if op='publish' then
 if not (data ? 'video') and data ? 'id' and exists(select from cp_private.sessions where id=(data->>'id')::bigint and (video is not null or series is not null or cover is not null)) then raise exception 'update_app'; end if;
 if exists(select from (values (data->>'video'),(data->>'cover'),(data->>'course_cover')) v(path) where path is not null and not exists(select from storage.objects o where o.bucket_id='de-recordings' and o.name=path)) then raise exception 'missing_file'; end if;
 if data ? 'id' then
 update cp_private.sessions set course_cover=case when data ? 'course_cover' then data->>'course_cover' else course_cover end,unit=coalesce(data->>'unit',unit),instructor=case when data ? 'instructor' then nullif(trim(data->>'instructor'),'') else instructor end,title=data->>'title',starts=(data->>'starts')::timestamptz,url=data->>'url',replay=(data->>'replay')::boolean,video=data->>'video',cover=data->>'cover',series=nullif(trim(data->>'series'),''),part=(data->>'part')::int where id=(data->>'id')::bigint;
 if not found then raise exception 'missing_session'; end if;
 else
 insert into cp_private.sessions(course_cover,unit,instructor,title,starts,url,replay,video,cover,series,part) values(data->>'course_cover',coalesce(data->>'unit','part'),nullif(trim(data->>'instructor'),''),data->>'title',(data->>'starts')::timestamptz,data->>'url',(data->>'replay')::boolean,data->>'video',data->>'cover',nullif(trim(data->>'series'),''),(data->>'part')::int);
 end if;
 if nullif(trim(data->>'series'),'') is not null and data ? 'unit' then
 update cp_private.sessions set course_cover=coalesce(data->>'course_cover',course_cover),unit=data->>'unit' where lower(series)=lower(trim(data->>'series'));
 end if;
 elsif op='moderate' then delete from public.cp_messages where id=(data->>'id')::bigint;
 else delete from cp_private.sessions where id=(data->>'id')::bigint; end if;
 end if;
 return jsonb_build_object('me',to_jsonb(me),'active',allowed,
 'members',case when me.admin then (select jsonb_agg(to_jsonb(m)||jsonb_build_object('admin',cp_private.is_admin(m.id),'owner',exists(select from cp_private.owners o join auth.users u on lower(u.email)=o.email where u.id=m.id)) order by m.name) from cp_private.members m) end,
 'payments',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('name',m.name) order by p.sent desc) from cp_private.payments p left join cp_private.members m on m.id=p.member where p.member=uid or me.admin),
 'viewing',coalesce((select jsonb_object_agg(lesson,to_jsonb(v)-'member') from cp_private.viewing v where member=uid),'{}'::jsonb),
 'sessions',(select jsonb_agg(case when allowed then to_jsonb(s) else to_jsonb(s)-'url'-'video'-'cover'-'course_cover' end order by s.starts desc) from cp_private.sessions s));
end $$;

create table cp_private.access_log(
 member uuid references cp_private.members on delete cascade,
 sid uuid primary key, device text not null, started timestamptz not null,
 seen timestamptz default now(), revoked timestamptz);
create index cp_recent on cp_private.access_log(member,seen desc);
revoke all on cp_private.access_log from public,anon,authenticated;
create function cp_private.session_status() returns text language sql stable security definer set search_path='' as $$
 select case
 when not exists(select from auth.sessions s join auth.users u on u.id=s.user_id where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid() and u.deleted_at is null and (s.not_after is null or s.not_after>now()))
 or exists(select from cp_private.access_log where sid=(auth.jwt()->>'session_id')::uuid and revoked is not null) then 'session_revoked'
 when not exists(select from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null) then 'confirm_email'
 when exists(select from cp_private.members where id=auth.uid() and blocked) then 'account_blocked'
 when coalesce(auth.jwt()->>'aal','aal1')<>'aal2' and exists(select from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified') then 'need_mfa'
 else 'ok' end
$$;
revoke all on function cp_private.session_status() from public,anon,authenticated;
create function public.de_access() returns boolean language sql stable security definer set search_path='' as $$
 select cp_private.session_status()='ok' and exists(select from cp_private.members where id=auth.uid() and not blocked)
$$;
revoke all on function public.de_access() from public,anon;
grant execute on function public.de_access() to authenticated;
create or replace function public.cp_active() returns boolean language sql stable security definer set search_path='' as $$
 select public.de_access() and (cp_private.is_admin(auth.uid()) or exists(select from cp_private.members m join auth.users u on u.id=m.id where not m.blocked and m.id=auth.uid() and u.deleted_at is null and u.email_confirmed_at is not null and m.expires>now()))
$$;
create or replace function public.de_file(action text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select public.de_access() and case when action='upload' then cp_private.is_admin(auth.uid()) and path ~ '^[a-f0-9-]{36}[.](mp4|webm|jpg|png|webp)$'
 when action='read' then cp_private.is_admin(auth.uid()) or (public.cp_active() and exists(select from cp_private.sessions where video=path or cover=path or course_cover=path))
 when action='clean' then cp_private.is_admin(auth.uid()) and not exists(select from cp_private.sessions where video=path or cover=path or course_cover=path) else false end
$$;
create or replace function public.cp_app(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare uid uuid:=auth.uid(); me cp_private.members; pay cp_private.payments;
dest text; allowed boolean; victim uuid; rowdata jsonb;
 sid_value uuid:=(auth.jwt()->>'session_id')::uuid;
 gate text:=cp_private.session_status();
begin
 if gate<>'ok' then raise exception '%',gate;end if;
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'confirm_email'; end if;
 select * into me from cp_private.members where id=uid;
 if me.blocked then raise exception 'account_blocked'; end if;
 if op='check_access' and me.id is not null then return 'true';end if;
 if op='join' then
 if data->>'terms' is distinct from '2026-12-24' then raise exception 'terms_required'; end if;
 insert into cp_private.terms_log(member,version) values(uid,'2026-12-24') on conflict do nothing;
 insert into cp_private.members(id,name) values(uid,trim(data->>'name')) on conflict do nothing;
 select * into me from cp_private.members where id=uid;
 end if;
 if me.id is null then
 if exists(select from cp_private.role_events where target=uid and action='delete_member') then return '{"join":true,"returning":true}';end if;
 return '{"join":true}';end if;
 if op in ('read','security','join') then
 insert into cp_private.access_log as a(member,sid,device,started)
 select uid,id,case when user_agent ilike '%Android%' then 'Android' when user_agent ilike '%iPhone%' then 'iPhone' when user_agent ilike '%Windows%' then 'Windows' when user_agent ilike '%Macintosh%' then 'Mac' else 'Browser' end,created_at from auth.sessions where id=sid_value and user_id=uid
 on conflict(sid) do update set seen=now() where a.seen<now()-interval '2 minutes';
 end if;
 if op='disconnect' then
 update cp_private.access_log set revoked=now() where member=uid and sid=(data->>'sid')::uuid and sid<>sid_value and revoked is null;
 end if;
 if op in ('security','disconnect') then
 return coalesce((select jsonb_agg(z order by z.seen desc) from (
 select a.sid,a.device,a.started,a.seen,a.sid=sid_value as here,
 a.revoked is null and exists(select from auth.sessions s where s.id=a.sid and (s.not_after is null or s.not_after>now())) as valid
 from cp_private.access_log a where a.member=uid order by (a.sid=sid_value) desc,a.seen desc limit 30) z),'[]'::jsonb);
 end if;
 me.admin:=cp_private.is_admin(uid);
 if op='delete_self' then
 if me.admin then raise exception 'protected_admin';end if;
 if not exists(select from auth.sessions where id=sid_value and user_id=uid and created_at>=now()-interval '10 minutes') then raise exception 'recent_login';end if;
 if data->>'confirmation' is distinct from 'DELETE' then raise exception 'confirm_delete';end if;
 op:='delete_member';
 data:=jsonb_build_object('target',uid,'confirm',left(uid::text,8),'self',true);
 elsif op='delete_member' then data:=data-'self';end if;
 update cp_private.members set admin=me.admin where id=uid and admin is distinct from me.admin;
 if op in ('block_member','unblock_member','delete_member') then
 victim:=(data->>'target')::uuid;
 if (not me.admin or uid=victim) and not (op='delete_member' and uid=victim and coalesce(data->>'self','')='true' and not me.admin) then raise exception 'forbidden'; end if;
 perform 1 from cp_private.members where id=victim for update;
 if not found or exists(select from auth.users u join cp_private.owners o on lower(u.email)=o.email where u.id=victim) or exists(select from cp_private.delegates where member=victim) then raise exception 'forbidden'; end if;
 if op='delete_member' then
 if data->>'confirm' is distinct from left(victim::text,8) then raise exception 'confirm_delete'; end if;
 if exists(select from cp_private.payments where member=victim and status='Inasubiri') then raise exception 'pending_payment'; end if;
 update cp_private.payments set member=null where member=victim;
 delete from public.cp_messages where sender=victim;
 delete from cp_private.terms_log where member=victim;
 delete from cp_private.members where id=victim;
 else update cp_private.members set blocked=(op='block_member') where id=victim; end if;
 insert into cp_private.role_events(actor,target,action) values(uid,victim,op);if victim=uid then return '{"removed":true}'; end if;
 end if;
 if op in ('grant_admin','revoke_admin') then
 if not me.admin or uid=(data->>'target')::uuid then raise exception 'forbidden'; end if;
 perform 1 from cp_private.members m join auth.users u on u.id=m.id where not m.blocked and m.id=(data->>'target')::uuid and u.email_confirmed_at is not null and u.deleted_at is null and not exists(select from cp_private.owners where email=lower(u.email)) for update of m;
 if not found then raise exception 'forbidden'; end if;
 if op='grant_admin' then
 insert into cp_private.delegates(member,granted_by) values((data->>'target')::uuid,uid) on conflict do nothing;
 else delete from cp_private.delegates where member=(data->>'target')::uuid; end if;
 update cp_private.members set admin=(op='grant_admin') where id=(data->>'target')::uuid;
 insert into cp_private.role_events(actor,target,action) values(uid,(data->>'target')::uuid,op);
 end if;
 allowed:=public.cp_active();
 if op='progress' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.sessions where id=(data->>'lesson')::bigint and replay and coalesce(video,url)=data->>'source' for share;
 if not found then raise exception 'missing_session'; end if;
 insert into cp_private.viewing as v(member,lesson,seconds,duration,done)
 values(uid,(data->>'lesson')::bigint,(data->>'seconds')::int,(data->>'duration')::int,(data->>'done')::boolean)
 on conflict(member,lesson) do update set seconds=excluded.seconds,duration=excluded.duration,done=excluded.done or v.done,touched=clock_timestamp();
 return 'true';
 end if;

 if op='publish_many' then
 if not me.admin then raise exception 'forbidden'; end if;
 if coalesce(jsonb_array_length(data->'lessons'),0) not between 1 and 30 then raise exception 'invalid_batch'; end if;
 insert into cp_private.submissions values(uid,(data->>'batch')::uuid) on conflict do nothing;
 if found then
 for rowdata in select value from jsonb_array_elements(data->'lessons') loop
 perform public.cp_app('publish',rowdata);
 end loop;
 end if;
 elsif op='send' then
 if not allowed then raise exception 'expired'; end if;
 perform 1 from cp_private.members where id=uid for update;
 if exists(select 1 from public.cp_messages where sender=uid and sent>clock_timestamp()-interval '1 second') then raise exception 'slow'; end if;
 insert into public.cp_messages(sender,name,body) values(uid,me.name,trim(data->>'body'));
 return 'true';
 elsif op='rename' then
 update cp_private.members set name=trim(data->>'name') where id=uid returning * into me;
 elsif op in ('publish','remove','moderate') then
 if not me.admin then raise exception 'forbidden'; end if;
 if op='publish' then
 if not (data ? 'video') and data ? 'id' and exists(select from cp_private.sessions where id=(data->>'id')::bigint and (video is not null or series is not null or cover is not null)) then raise exception 'update_app'; end if;
 if exists(select from (values (data->>'video'),(data->>'cover'),(data->>'course_cover')) v(path) where path is not null and not exists(select from storage.objects o where o.bucket_id='de-recordings' and o.name=path)) then raise exception 'missing_file'; end if;
 if data ? 'id' then
 update cp_private.sessions set course_cover=case when data ? 'course_cover' then data->>'course_cover' else course_cover end,unit=coalesce(data->>'unit',unit),instructor=case when data ? 'instructor' then nullif(trim(data->>'instructor'),'') else instructor end,title=data->>'title',starts=(data->>'starts')::timestamptz,url=data->>'url',replay=(data->>'replay')::boolean,video=data->>'video',cover=data->>'cover',series=nullif(trim(data->>'series'),''),part=(data->>'part')::int where id=(data->>'id')::bigint;
 if not found then raise exception 'missing_session'; end if;
 else
 insert into cp_private.sessions(course_cover,unit,instructor,title,starts,url,replay,video,cover,series,part) values(data->>'course_cover',coalesce(data->>'unit','part'),nullif(trim(data->>'instructor'),''),data->>'title',(data->>'starts')::timestamptz,data->>'url',(data->>'replay')::boolean,data->>'video',data->>'cover',nullif(trim(data->>'series'),''),(data->>'part')::int);
 end if;
 if nullif(trim(data->>'series'),'') is not null and data ? 'unit' then
 update cp_private.sessions set course_cover=coalesce(data->>'course_cover',course_cover),unit=data->>'unit' where lower(series)=lower(trim(data->>'series'));
 end if;
 elsif op='moderate' then delete from public.cp_messages where id=(data->>'id')::bigint;
 else delete from cp_private.sessions where id=(data->>'id')::bigint; end if;
 end if;
 return jsonb_build_object('me',to_jsonb(me),'active',allowed,
 'members',case when me.admin then (select jsonb_agg(to_jsonb(m)||jsonb_build_object('admin',cp_private.is_admin(m.id),'owner',exists(select from cp_private.owners o join auth.users u on lower(u.email)=o.email where u.id=m.id)) order by m.name) from cp_private.members m) end,
 'payments',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('name',m.name) order by p.sent desc) from cp_private.payments p left join cp_private.members m on m.id=p.member where p.member=uid or me.admin),
 'viewing',coalesce((select jsonb_object_agg(lesson,to_jsonb(v)-'member') from cp_private.viewing v where member=uid),'{}'::jsonb),
 'sessions',(select jsonb_agg(case when allowed then to_jsonb(s) else to_jsonb(s)-'url'-'video'-'cover'-'course_cover' end order by s.starts desc) from cp_private.sessions s));
end $$;
