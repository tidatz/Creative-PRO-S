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
