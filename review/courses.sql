-- DE only. Review and rehearse on a restored copy before applying.
begin;
create table cp_private.products(
 id bigint primary key, series_key text unique, price integer check(price>0),
 description text not null default '' check(length(description)<=1500),
 published boolean not null default false,
 check(not published or price is not null));
create table cp_private.course_orders(
 request_id uuid primary key default gen_random_uuid(),
 member uuid references cp_private.members on delete set null,
 product bigint not null references cp_private.products,
 amount integer not null check(amount>0), ref text unique,
 status text not null default 'Inasubiri' check(status in ('Inasubiri','Imethibitishwa','Imekataliwa')),
 sent timestamptz not null default now(), reviewed timestamptz);
create unique index one_course_purchase on cp_private.course_orders(member,product)
 where status in ('Inasubiri','Imethibitishwa');
create table cp_private.course_legacy(member uuid references cp_private.members on delete cascade,
 product bigint references cp_private.products, until_time timestamptz not null,primary key(member,product));
create table cp_private.course_prices(product bigint references cp_private.products,actor uuid,
 price integer,at_time timestamptz not null default now());
alter table cp_private.products enable row level security;
alter table cp_private.course_orders enable row level security;
alter table cp_private.course_legacy enable row level security;
alter table cp_private.course_prices enable row level security;
revoke all on cp_private.products,cp_private.course_orders,cp_private.course_prices,cp_private.course_legacy from public,anon,authenticated;
alter table cp_private.sessions add column product bigint references cp_private.products;
create function cp_private.link_product() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.product is not null and (not new.replay or lower(old.series) is distinct from lower(new.series)) then
  raise exception 'product_change_requires_review';
 end if;
 if new.replay and new.product is null then
  insert into cp_private.products(id,series_key) values(new.id,lower(new.series))
   on conflict(series_key) do update set series_key=excluded.series_key returning id into new.product;
 end if;
 return new;
end $$;
revoke all on function cp_private.link_product() from public,anon,authenticated;
create trigger de_product_link before insert or update of replay,series on cp_private.sessions
 for each row execute function cp_private.link_product();
do $$ declare lid bigint;
begin
 for lid in select id from cp_private.sessions where replay order by id loop
  update cp_private.sessions set replay=true where id=lid;
 end loop;
 update cp_private.products set price=25000,published=true where id=2 and series_key='vibe coding';
 if not found then raise exception 'check_vibe_course_identity';end if;
end $$;
create function cp_private.preserve_course() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.price is not null and old.price is null then
  insert into cp_private.course_legacy select id,new.id,expires from cp_private.members where expires>now()
  on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function cp_private.preserve_course() from public,anon,authenticated;
create trigger de_preserve before update of price on cp_private.products for each row execute function cp_private.preserve_course();
insert into cp_private.course_legacy select id,2,expires from cp_private.members where expires>now();
create function cp_private.can_study(pid bigint) returns boolean language sql stable security definer set search_path='' as $$
select public.de_access() and (cp_private.is_admin(auth.uid()) or
 exists(select from cp_private.products p where p.id=pid and p.price is null and public.cp_active()) or
 exists(select from cp_private.course_legacy where member=auth.uid() and product=pid and until_time>now()) or
 exists(select from cp_private.course_orders where member=auth.uid() and product=pid and status='Imethibitishwa'))
$$;
revoke all on function cp_private.can_study(bigint) from public,anon,authenticated;
create function public.de_catalog() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(c order by c.id desc),'[]') from (
 select p.id,coalesce(max(s.series),max(s.title)) title,p.price,p.description,
 jsonb_agg(jsonb_build_object('id',s.id,'title',s.title) order by s.part,s.id) lessons
 from cp_private.products p join cp_private.sessions s on s.product=p.id
 where p.published and s.replay group by p.id
) c
$$;
revoke all on function public.de_catalog() from public;
grant execute on function public.de_catalog() to anon,authenticated;
create function public.de_course_settings(pid bigint,amount integer,details text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.de_access() or not cp_private.is_admin(auth.uid()) then raise exception 'forbidden'; end if;
 if amount is null or amount<1 then raise exception 'invalid_price';end if;
 update cp_private.products set price=amount,description=trim(details),published=true where id=pid;
 if not found then raise exception 'missing_course';end if;
 insert into cp_private.course_prices(product,actor,price) values(pid,auth.uid(),amount);
end $$;
revoke all on function public.de_course_settings(bigint,integer,text) from public,anon;
grant execute on function public.de_course_settings(bigint,integer,text) to authenticated;
create function public.de_course_gateway(token text,action text,who uuid default null,pid bigint default null,
 quote integer default null,request uuid default null,reference text default null,result text default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare o cp_private.course_orders; amount_due integer;
begin
 if not exists(select from cp_private.gateway where digest=sha256(convert_to(token,'UTF8'))) then raise exception 'forbidden';end if;
 if action='reserve' then
  perform 1 from cp_private.members where id=who and not blocked for update;
  if not found then raise exception 'forbidden';end if;
  select price into amount_due from cp_private.products where id=pid and published and exists(select from cp_private.sessions where product=pid and replay) for share;
  if not found or amount_due is distinct from quote then raise exception 'price_changed';end if;
  select * into o from cp_private.course_orders where member=who and product=pid and status<>'Imekataliwa' for update;
  if not found then
   if (select count(*) from cp_private.course_orders where member=who and sent>now()-interval '1 hour')>=5 then raise exception 'slow';end if;
   insert into cp_private.course_orders(member,product,amount) values(who,pid,amount_due) returning * into o;
  end if;
  if o.amount<>quote and o.status='Inasubiri' then raise exception 'resolve_previous_order';end if;
 elsif action='bind' then
  update cp_private.course_orders set ref=reference where request_id=request and member=who and ref is null and status='Inasubiri' returning * into o;
  if not found then select * into o from cp_private.course_orders where request_id=request and member=who and ref=reference;end if;
 elsif action='lookup' then
  select * into o from cp_private.course_orders where ref=reference and (who is null or member=who);
 elsif action='cancel' then
  update cp_private.course_orders set status='Imekataliwa',reviewed=now() where request_id=request and member=who and ref is null and status='Inasubiri' returning * into o;
 elsif action='settle' then
  select * into o from cp_private.course_orders where ref=reference for update;
  if o.status='Inasubiri' and result in ('completed','expired','failed') then
   update cp_private.course_orders set status=case when result='completed' then 'Imethibitishwa' else 'Imekataliwa' end,reviewed=now() where request_id=o.request_id returning * into o;
  end if;
 end if;
 if o.request_id is null then raise exception 'missing';end if;
 return to_jsonb(o);
end $$;
revoke all on function public.de_course_gateway(text,text,uuid,bigint,integer,uuid,text,text) from public,authenticated;
grant execute on function public.de_course_gateway(text,text,uuid,bigint,integer,uuid,text,text) to anon;
-- Keep original authorization and legacy RPC shape. Fail closed on upstream drift.
do $outer$
declare body text:=pg_get_functiondef('public.cp_app(text,jsonb)'::regprocedure);
begin
 if position('case when allowed then to_jsonb(s)' in body)=0 or position('if not allowed then raise exception ''expired''; end if;' in body)=0 then raise exception 'review_app_version';end if;
 body:=replace(body,$a$if op='progress' then
 if not allowed then raise exception 'expired'; end if;$a$,$b$if op='progress' then
 if not exists(select from cp_private.sessions where id=(data->>'lesson')::bigint and replay and cp_private.can_study(product)) then raise exception 'expired'; end if;$b$);
 body:=replace(body,'case when allowed then to_jsonb(s)', $a$jsonb_build_object('course_access',s.replay and cp_private.can_study(s.product),'price',(select price from cp_private.products where id=s.product),'description',(select description from cp_private.products where id=s.product)) || case when (not s.replay and allowed) or (s.replay and cp_private.can_study(s.product)) then to_jsonb(s)$a$);
 body:=replace(body,$a$'viewing',coalesce$a$,$b$'orders',(select jsonb_agg(to_jsonb(o)-'request_id' order by o.sent desc) from cp_private.course_orders o where member=uid or me.admin),'viewing',coalesce$b$);
 body:=replace(body,'if exists(select from cp_private.payments where member=victim',$a$if exists(select from cp_private.course_orders where member=victim and status='Inasubiri') or exists(select from cp_private.payments where member=victim$a$);
 if position('cp_private.can_study(product)' in body)=0 or position('course_orders where member=victim' in body)=0 or position('''orders''' in body)=0 then raise exception 'review_contract';end if;
 execute body;
end $outer$;
create or replace function public.de_file(action text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select public.de_access() and case when action='upload' then cp_private.is_admin(auth.uid()) and path ~ '^[a-f0-9-]{36}[.](mp4|webm|jpg|png|webp)$'
 when action='read' then cp_private.is_admin(auth.uid()) or exists(select from cp_private.sessions where replay and cp_private.can_study(product) and (video=path or cover=path or course_cover=path))
 when action='clean' then cp_private.is_admin(auth.uid()) and not exists(select from cp_private.sessions where video=path or cover=path or course_cover=path) else false end
$$;
commit;
