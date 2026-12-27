-- Apply after courses.sql and cover-products.sql in isolated QA first.
begin;
create table cp_private.creators(
 member uuid primary key references cp_private.members,
 bio text not null check(length(bio) between 10 and 600),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 feedback text, reviewer uuid, updated timestamptz not null default now()
);
create table cp_private.submitted_courses(
 id uuid primary key default gen_random_uuid(), author uuid not null references cp_private.creators,
 title text not null check(length(title) between 3 and 90), category text not null check(length(category) between 2 and 60),
 description text not null check(length(description) between 10 and 1500),
 price integer not null check(price>=0), art text not null, lessons jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 feedback text, reviewer uuid, product bigint unique references cp_private.products, updated timestamptz not null default now()
);
create table cp_private.market_rules(
 revision bigint generated always as identity primary key, rate integer not null check(rate between 0 and 100),
 minimum integer check(minimum>0), withdrawal_rate integer not null default 0 check(withdrawal_rate between 0 and 99), actor uuid, changed timestamptz not null default now()
);
insert into cp_private.market_rules(rate) values (20);
create table cp_private.withdrawals(
 id uuid primary key default gen_random_uuid(), creator uuid not null references cp_private.creators,
 amount integer not null check(amount>0),
 fee_rate integer not null default 0 check(fee_rate between 0 and 99),
 fee integer generated always as (floor(amount::numeric*fee_rate/100)::integer) stored,
 net integer generated always as (amount-floor(amount::numeric*fee_rate/100)::integer) stored,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created timestamptz not null default now(), reviewer uuid, reviewed timestamptz
);
create unique index market_pending on cp_private.withdrawals(creator) where status='pending';
create table cp_private.market_log(
 id bigint generated always as identity primary key, actor uuid not null, action text not null, target text, stamp timestamptz not null default now()
);
create table cp_private.student_courses(
 member uuid references cp_private.members on delete cascade, product bigint references cp_private.products,
 saved boolean not null default false, enrolled boolean not null default false, primary key(member,product)
);
do $$declare t text;begin
 foreach t in array array['creators','submitted_courses','market_rules','withdrawals','market_log','student_courses'] loop
  execute format('alter table cp_private.%I enable row level security',t);
  execute format('revoke all on cp_private.%I from public,anon,authenticated',t);
 end loop;
end$$;
alter table cp_private.products add column creator uuid references cp_private.creators,
 add column category text not null default 'Technology',
 add column kind text not null default 'paid' check(kind in ('community','paid','free'));
update cp_private.products set kind='community' where price is null;
alter table cp_private.products drop constraint products_price_check, drop constraint products_check;
alter table cp_private.products add constraint market_publishable check (not published or
 (kind='community' and price is null and creator is null) or
 (kind='paid' and price is not null and price>0) or
 (kind='free' and price is not null and price=0));
alter table cp_private.products add check(price is null or price>0 or (price=0 and kind='free'));
alter table cp_private.course_orders add column seller uuid references cp_private.creators,
 add column commission integer not null default 100 check(commission between 0 and 100),
 add column creator_amount integer not null default 0 check(creator_amount between 0 and amount);
create function cp_private.quote_split() returns trigger language plpgsql security definer set search_path='' as $$
begin
 select creator into new.seller from cp_private.products where id=new.product and kind='paid' and published and price=new.amount;
 if not found or new.member=new.seller then raise exception 'invalid_order';end if;
 if new.seller is not null then
  select rate into new.commission from cp_private.market_rules order by revision desc limit 1;
  new.creator_amount:=floor(new.amount::numeric*(100-new.commission)/100);
 end if;
 return new;
end$$;
revoke all on function cp_private.quote_split() from public,anon,authenticated;
create trigger market_split before insert on cp_private.course_orders for each row execute function cp_private.quote_split();

-- Admin tools remain privileged. Personal chat, calls and live links require subscription.
create or replace function public.cp_active() returns boolean language sql stable security definer set search_path='' as $$
 select public.de_access() and exists(select from cp_private.members where id=auth.uid() and not blocked and expires>now())
$$;
create or replace function cp_private.can_study(pid bigint) returns boolean language sql stable security definer set search_path='' as $$
 select public.de_access() and (
 exists(select from cp_private.products p where p.id=pid and (p.creator=auth.uid() or (p.kind='community' and p.published and public.cp_active())))
 or exists(select from cp_private.student_courses where member=auth.uid() and product=pid and enrolled)
 or exists(select from cp_private.course_legacy where member=auth.uid() and product=pid and until_time>now())
 or exists(select from cp_private.course_orders where member=auth.uid() and product=pid and status='Imethibitishwa'))
$$;
-- A newly published product is not a grandfathered course.
drop trigger de_preserve on cp_private.products;
create or replace function public.de_course_settings(pid bigint,amount integer,details text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.de_access() is not true or not cp_private.is_admin(auth.uid()) or amount is null or amount<1 then raise exception 'forbidden';end if;
 update cp_private.products set price=amount,description=trim(details),published=true,kind='paid' where id=pid and creator is null;
 if not found then raise exception 'invalid_course';end if;
 insert into cp_private.course_prices(product,actor,price) values(pid,auth.uid(),amount);
end$$;

create function cp_private.available(who uuid) returns bigint language sql stable security definer set search_path='' as $$
 select coalesce((select sum(creator_amount) from cp_private.course_orders where seller=who and status='Imethibitishwa'),0)
 - coalesce((select sum(amount) from cp_private.withdrawals where creator=who and status in ('pending','approved')),0)
$$;
revoke all on function cp_private.available(uuid) from public,anon,authenticated;
create function cp_private.approved(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from cp_private.creators where member=who and status='approved')
$$;
revoke all on function cp_private.approved(uuid) from public,anon,authenticated;

-- Creator uploads use existing private bucket and one-time, server-issued filenames.
create table cp_private.creator_assets(
 file text primary key, member uuid not null references cp_private.creators, created timestamptz not null default now()
);
alter table cp_private.creator_assets enable row level security;
revoke all on cp_private.creator_assets from public,anon,authenticated;
create or replace function public.de_file(action text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select public.de_access() and case when action='upload' then
  (cp_private.is_admin(auth.uid()) and path ~ '^[a-f0-9-]{36}[.](mp4|webm|jpg|png|webp)$') or
  (cp_private.approved(auth.uid()) and exists(select from cp_private.creator_assets where file=path and member=auth.uid() and created>now()-interval '1 hour'))
 when action='read' then cp_private.is_admin(auth.uid()) or
  exists(select from cp_private.creator_assets where file=path and member=auth.uid()) or
  exists(select from cp_private.sessions where replay and cp_private.can_study(product) and path in (video,cover,course_cover))
 when action='clean' then (cp_private.is_admin(auth.uid()) or exists(select from cp_private.creator_assets where file=path and member=auth.uid()))
  and not exists(select from cp_private.sessions where path in (video,cover,course_cover))
  and not exists(select from cp_private.submitted_courses d where status<>'rejected' and (art=path or exists(select from jsonb_array_elements(d.lessons) l where l->>'video'=path)))
 else false end
$$;

create table cp_private.moderators(member uuid primary key references cp_private.members on delete cascade);
alter table cp_private.moderators enable row level security;
revoke all on cp_private.moderators from public,anon,authenticated;
create function public.de_market(op text,data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); adm boolean; own boolean; target text:=data->>'target'; verdict text:=data->>'decision';
 note text:=left(trim(data->>'feedback'),500); c cp_private.submitted_courses; rule cp_private.market_rules;
 item jsonb; n int:=0; pid bigint; lid bigint; val int; f text; person text;
begin
 if public.de_access() is not true then raise exception 'forbidden';end if;
 adm:=cp_private.is_admin(u);
 own:=adm and exists(select from auth.users a join cp_private.owners o on lower(a.email)=o.email where a.id=u and a.email_confirmed_at is not null and a.deleted_at is null);
 select * into rule from cp_private.market_rules order by revision desc limit 1;
 if op='read' then
  return jsonb_build_object(
   'owner',own,'withdrawal_rate',rule.withdrawal_rate,
   'creator_directory',case when adm then (select jsonb_object_agg(member,status) from cp_private.creators) end,
   'moderator',exists(select from cp_private.moderators where member=u),
   'mods',case when own then (select jsonb_agg(member) from cp_private.moderators) end,'rate',rule.rate,'minimum',rule.minimum,'revision',rule.revision,
   'creator',(select to_jsonb(a)-'reviewer' from cp_private.creators a where member=u),
   'available',cp_private.available(u),
   'sales',(select count(*) from cp_private.course_orders where seller=u and status='Imethibitishwa'),
   'earned',(select coalesce(sum(creator_amount),0) from cp_private.course_orders where seller=u and status='Imethibitishwa'),
   'reconciliation',case when own then (select coalesce(jsonb_agg(jsonb_build_object('ref',o.ref,'amount',o.amount,'outcome',d.outcome,'last_seen',d.last_seen) order by d.last_seen desc),'[]'::jsonb) from cp_private.course_reconciliation d join cp_private.course_orders o on o.request_id=d.request_id) end,
   'income',case when own then (select coalesce(sum(amount-creator_amount),0) from cp_private.course_orders where status='Imethibitishwa') end,
   'saved',(select jsonb_agg(product) from cp_private.student_courses where member=u and saved),
   'applications',case when adm then (select jsonb_agg(jsonb_build_object('id',a.member,'name',m.name,'bio',a.bio)) from cp_private.creators a join cp_private.members m on a.member=m.id where a.status='pending' and a.member<>u) end,
   'courses',(select jsonb_agg(to_jsonb(d)-'reviewer'||jsonb_build_object('name',m.name) order by d.updated desc) from cp_private.submitted_courses d join cp_private.members m on m.id=d.author where d.author=u or (adm and d.status='pending')),
   'requests',(select jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'fee_rate',w.fee_rate,'fee',w.fee,'net',w.net,'status',w.status,'name',m.name,'mine',w.creator=u,'created',w.created) order by w.created desc) from cp_private.withdrawals w join cp_private.members m on m.id=w.creator where w.creator=u or own));
 elsif op='edit_source' and adm then
  select to_jsonb(s) into item from cp_private.sessions s where s.id=target::bigint
    and not exists(select from cp_private.products p where p.id=s.product and p.creator is not null);
  if not found then raise exception 'forbidden';end if;
  insert into cp_private.market_log(actor,action,target) values(u,op,target);
  return item;
 elsif op='moderator' then
  if not own or auth.jwt()->>'aal' is distinct from 'aal2' or target::uuid=u or cp_private.is_admin(target::uuid) then raise exception 'forbidden';end if;
  if verdict='add' then insert into cp_private.moderators values(target::uuid);
  elsif verdict='remove' then delete from cp_private.moderators where member=target::uuid;
  else raise exception 'invalid';end if;
 elsif op in ('messages','moderate') then
  if not adm and not exists(select from cp_private.moderators where member=u) then raise exception 'forbidden';end if;
  if op='messages' then
   return coalesce((select jsonb_agg(to_jsonb(t) order by id desc) from
    (select id,name,body,sent,filename,choices from public.cp_messages order by id desc limit 50)t),'[]'::jsonb);
  end if;
  delete from public.cp_messages where id=target::bigint;
  if not found then raise exception 'missing';end if;
 elsif op='apply' then
  insert into cp_private.creators(member,bio) values(u,trim(data->>'bio'))
  on conflict(member) do update set bio=excluded.bio,status='pending',feedback=null,reviewer=null,updated=now() where cp_private.creators.status='rejected';
  if not found then raise exception 'already_applied';end if;
 elsif op='creator_grant' then
  if not adm or target::uuid=u then raise exception 'forbidden';end if;
  perform 1 from cp_private.members m join auth.users a on a.id=m.id
   where m.id=target::uuid and not m.blocked and a.email_confirmed_at is not null and a.deleted_at is null for update of m;
  if not found then raise exception 'forbidden';end if;
  insert into cp_private.creators(member,bio,status,reviewer) values(target::uuid,'Creator approved by administrator','approved',u)
  on conflict(member) do update set status='approved',feedback=null,reviewer=u,updated=now()
   where cp_private.creators.status<>'approved';
  if not found then return 'true';end if;
 elsif op='asset_status' then
  if not cp_private.approved(u) or not exists(select from cp_private.creator_assets where file=target and member=u)
   then raise exception 'forbidden';end if;
  if exists(select from storage.objects where bucket_id='de-recordings' and name=target) then return to_jsonb('ready'::text);end if;
  if public.de_file('upload',target) then return to_jsonb('retry'::text);end if;
  return to_jsonb('expired'::text);
 elsif op='asset' then
  if not cp_private.approved(u) or coalesce(data->>'ext','') not in ('jpg','png','webp','mp4','webm') then raise exception 'forbidden';end if;
  perform 1 from cp_private.creators where member=u for update;
  if (select count(*) from cp_private.creator_assets where member=u and created>now()-interval '1 hour')>=64 then raise exception 'slow';end if;
  f:=gen_random_uuid()::text||'.'||(data->>'ext');
  insert into cp_private.creator_assets(file,member) values(f,u);
  return to_jsonb(f);
 elsif op='submit' then
  if not cp_private.approved(u) or jsonb_typeof(data->'lessons') is distinct from 'array' or jsonb_array_length(data->'lessons') not between 1 and 30 then raise exception 'forbidden';end if;
  if pg_column_size(data)>65536 or
    (select count(distinct l->>'video') from jsonb_array_elements(data->'lessons') l)<>jsonb_array_length(data->'lessons')
    then raise exception 'invalid_lessons';end if;
  perform 1 from cp_private.creators where member=u for update;
  select * into c from cp_private.submitted_courses where id=(data->>'id')::uuid and author=u;
  if found then
   if (c.title,c.category,c.description,c.price,c.art,c.lessons) is distinct from
    (trim(data->>'title'),trim(data->>'category'),trim(data->>'description'),(data->>'price')::int,data->>'art',data->'lessons') then raise exception 'submission_conflict';end if;
   return 'true';
  end if;
  if not exists(select from cp_private.creator_assets a join storage.objects o on o.name=a.file and o.bucket_id='de-recordings'
    where a.member=u and a.file=data->>'art' and a.file ~ '[.](jpg|webp|png)$' and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')) then raise exception 'missing_cover';end if;
  if exists(select from cp_private.submitted_courses d cross join lateral jsonb_array_elements(d.lessons) a
   join jsonb_array_elements(data->'lessons') b on a->>'video'=b->>'video' where d.status<>'rejected') then raise exception 'video_in_use';end if;
  for item in select * from jsonb_array_elements(data->'lessons') loop
   if jsonb_typeof(item) is distinct from 'object' or item - 'title' - 'video'<>'{}'::jsonb
     or jsonb_typeof(item->'title') is distinct from 'string' or coalesce(length(trim(item->>'title')),0) not between 3 and 110 or not exists(select from cp_private.creator_assets a join storage.objects o on o.name=a.file and o.bucket_id='de-recordings'
    where a.member=u and a.file=item->>'video' and a.file ~ '[.](mp4|webm)$' and o.metadata->>'mimetype' in ('video/mp4','video/webm')) then raise exception 'invalid_lesson';end if;
  end loop;
  insert into cp_private.submitted_courses(id,author,title,category,description,price,art,lessons)
   values((data->>'id')::uuid,u,trim(data->>'title'),trim(data->>'category'),trim(data->>'description'),(data->>'price')::int,data->>'art',data->'lessons');
 elsif op in ('creator_review','course_review','withdraw_review') then
  if not adm or coalesce(verdict,'') not in ('approved','rejected') or (verdict='rejected' and coalesce(length(note),0)<3) then raise exception 'forbidden';end if;
  if op='creator_review' then
   update cp_private.creators set status=verdict,feedback=note,reviewer=u,updated=now() where member=target::uuid and member<>u and status='pending';
   if not found then raise exception 'forbidden';end if;
  elsif op='withdraw_review' then
   if not own or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'forbidden';end if;
   perform pg_advisory_xact_lock(815713,8101);
   if verdict='approved' and exists(select from cp_private.withdrawals where id=target::uuid and cp_private.available(creator)<0) then raise exception 'invalid_balance';end if;
   update cp_private.withdrawals set status=verdict,reviewer=u,reviewed=now() where creator<>u and id=target::uuid and status='pending';
   if not found then raise exception 'forbidden';end if;
  else
   select * into c from cp_private.submitted_courses where id=target::uuid and status='pending' and author<>u for update;
   if not found or not cp_private.approved(c.author) then raise exception 'forbidden';end if;
   if verdict='approved' then
    perform pg_advisory_xact_lock(hashtext(lower(c.title)));
    if exists(select from cp_private.products where series_key=lower(c.title)) then raise exception 'title_taken';end if;
    select name into person from cp_private.members where id=c.author and not blocked;
    if not found or not exists(select from storage.objects where bucket_id='de-recordings' and name=c.art) then raise exception 'missing';end if;
    for item in select * from jsonb_array_elements(c.lessons) loop
     n:=n+1;
     if not exists(select from storage.objects where bucket_id='de-recordings' and name=item->>'video') then raise exception 'missing';end if;
     insert into cp_private.sessions(title,starts,replay,video,series,part,instructor,course_cover)
      values(trim(item->>'title'),now(),true,item->>'video',c.title,n,left(person,60),c.art) returning product,id into pid,lid;
     if n=1 and pid<>lid then raise exception 'title_taken';end if;
    end loop;
    update cp_private.products set creator=c.author,price=c.price,category=c.category,description=c.description,published=true,kind=case when c.price=0 then 'free' else 'paid' end where id=pid;
   end if;
   update cp_private.submitted_courses set product=pid,status=verdict,feedback=note,reviewer=u,updated=now() where id=c.id;
  end if;
 elsif op='rules' then
  if not own or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'forbidden';end if;
  perform pg_advisory_xact_lock(815713,8101);
  if (data->>'revision')::bigint is distinct from (select max(revision) from cp_private.market_rules) then raise exception 'stale';end if;
  insert into cp_private.market_rules(rate,minimum,withdrawal_rate,actor)
   select (data->>'rate')::int,(data->>'minimum')::int,withdrawal_rate,u from cp_private.market_rules order by revision desc limit 1;
 elsif op='withdraw_rules' then
  if not adm or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'forbidden';end if;
  perform pg_advisory_xact_lock(815713,8101);
  if (data->>'revision')::bigint is distinct from (select max(revision) from cp_private.market_rules) then raise exception 'stale';end if;
  if (data->>'minimum')::int is null or (data->>'minimum')::int<=0 then raise exception 'invalid_minimum';end if;
  insert into cp_private.market_rules(rate,minimum,withdrawal_rate,actor)
   select rate,(data->>'minimum')::int,(data->>'withdrawal_rate')::int,u from cp_private.market_rules order by revision desc limit 1;
 elsif op='withdraw' then
  val:=(data->>'amount')::int;
  perform 1 from cp_private.creators where member=u and status='approved' for update;
  if not found then raise exception 'forbidden';end if;
  perform pg_advisory_xact_lock(815713,8101);
  select * into rule from cp_private.market_rules order by revision desc limit 1;
  if (data->>'revision')::bigint is distinct from rule.revision then raise exception 'stale';end if;
  if rule.minimum is null or val is null or val<rule.minimum or val>cp_private.available(u) then raise exception 'invalid_balance';end if;
  insert into cp_private.withdrawals(creator,amount,fee_rate) values(u,val,rule.withdrawal_rate);
 elsif op in ('save','enroll') then
  select id into pid from cp_private.products where id=target::bigint and published and kind<>'community' and (op='save' or kind='free') for share;
  if not found then raise exception 'forbidden';end if;
  insert into cp_private.student_courses(member,product,saved,enrolled) values(u,pid,op='save' and coalesce((data->>'saved')::boolean,false),op='enroll')
   on conflict(member,product) do update set saved=case when op='save' then excluded.saved else cp_private.student_courses.saved end,
    enrolled=cp_private.student_courses.enrolled or excluded.enrolled;
  return 'true';
 elsif op='community' and adm then
  update cp_private.products set kind='community',published=true,category='Technology' where id=target::bigint and creator is null and price is null;
  if not found then raise exception 'forbidden';end if;
 else raise exception 'forbidden';end if;
 insert into cp_private.market_log(actor,action,target) values(u,op,left(target,80));
 return 'true';
end$$;
revoke all on function public.de_market(text,jsonb) from public,anon;
grant execute on function public.de_market(text,jsonb) to authenticated;
-- Ensure admin publication does not overwrite a creator series or remove sold content.
create function cp_private.market_protect() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'INSERT' and exists(select from cp_private.products where id=old.product and creator is not null) then raise exception 'creator_managed';end if;
 if tg_op='UPDATE' and (new.video is distinct from old.video or new.url is distinct from old.url or not new.replay)
 and exists(select from cp_private.course_orders where product=old.product and status<>'Imekataliwa') then raise exception 'course_in_use';end if;
 if tg_op='DELETE' then
  if exists(select from cp_private.course_orders where product=old.product and status<>'Imekataliwa') then raise exception 'course_in_use';end if;
  return old;
 end if;
 if exists(select from cp_private.products where creator is not null and series_key=lower(new.series)) then raise exception 'creator_managed';end if;
 return new;
end$$;
revoke all on function cp_private.market_protect() from public,anon,authenticated;
create trigger market_protect before insert or update or delete on cp_private.sessions for each row execute function cp_private.market_protect();

-- Extend the existing authenticated read. Refuse unknown upstream definitions.
do $patch$
declare body text:=pg_get_functiondef('public.cp_app(text,jsonb)'::regprocedure);
begin
 body:=replace(body,'update cp_private.payments set member=null where member=victim;', $b$
 if exists(select from cp_private.creators where member=victim) then
  perform 1 from cp_private.creators where member=victim for update;
  if exists(select from cp_private.creator_assets where member=victim) or exists(select from cp_private.withdrawals where creator=victim) then
   raise exception 'creator_retention_review';
  end if;
  delete from cp_private.creators where member=victim;
 end if;
 update cp_private.payments set member=null where member=victim;$b$);
 body:=replace(body,$a$'active',allowed,$a$,$b$'active',allowed,'market',public.de_market('read'),$b$);
 body:=replace(body,$a$'course_access',s.replay$a$,$b$'published',exists(select from cp_private.products where id=s.product and published),'kind',(select kind from cp_private.products where id=s.product),'creator_course',exists(select from cp_private.products where id=s.product and creator is not null),'course_access',s.replay$b$);
 body:=replace(body,'from cp_private.sessions s));','from cp_private.sessions s where me.admin or (allowed and not s.replay) or exists(select from cp_private.products where id=s.product and published and (kind<>''community'' or allowed)) or cp_private.can_study(s.product)));');
 if position('creator_retention_review' in body)=0 or position('public.de_market(' in body)=0 or position('creator_course' in body)=0 or position('where me.admin or (allowed and not s.replay)' in body)=0 then raise exception 'review_contract';end if;
 execute body;
end $patch$;
create or replace function public.de_catalog() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(c order by c.id desc),'[]') from (
 select p.id,coalesce(max(s.series),max(s.title)) title,p.price,p.description,p.category,p.kind,
 jsonb_agg(jsonb_build_object('id',s.id,'title',s.title) order by s.part,s.id) lessons
 from cp_private.products p join cp_private.sessions s on s.product=p.id
 where p.published and s.replay and p.kind in ('paid','free') group by p.id
) c
$$;
commit;
