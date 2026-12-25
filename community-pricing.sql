begin;
create table cp_private.community_price(singleton boolean primary key default true check(singleton),amount integer not null check(amount between 500 and 10000000));
insert into cp_private.community_price values(true,2000);
revoke all on cp_private.community_price from public,anon,authenticated;
alter table cp_private.community_price enable row level security;
create function public.de_community_price(new_amount integer default null) returns integer language plpgsql security definer set search_path='' as $$
declare v integer;
begin
 if new_amount is not null then
 if cp_private.session_status()<>'ok' or not exists(select from auth.users u join cp_private.owners o on o.email=lower(u.email) where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null) then raise exception 'forbidden';end if;
 update cp_private.community_price set amount=new_amount where singleton;
 end if;
 select amount into v from cp_private.community_price where singleton;
 return v;
end $$;
revoke all on function public.de_community_price(integer) from public,anon,authenticated;
grant execute on function public.de_community_price(integer) to anon,authenticated;
-- Existing pending and settled records are untouched.
alter table cp_private.payments drop constraint payments_amount_check;
alter table cp_private.payments add constraint payments_amount_range check(amount between 500 and 10000000);
alter table cp_private.payments alter column amount set default public.de_community_price();
create or replace function public.cp_gateway(token text,action text,who uuid default null,request uuid default null,reference text default null,result text default null)
returns jsonb language plpgsql security definer set search_path='' set timezone='Africa/Dar_es_Salaam' as $$
declare p cp_private.payments;
begin
 if not exists(select 1 from cp_private.gateway where digest=sha256(convert_to(token,'UTF8'))) then raise exception 'forbidden'; end if;
 if action='reserve' then
 perform 1 from cp_private.members where id=who for update;
 if not found then raise exception 'member'; end if;
 select * into p from cp_private.payments where member=who and status='Inasubiri' for update;
 if p.id is null then
 if coalesce(result,'2000') !~ '^[0-9]{1,8}$' or coalesce(result,'2000')::integer<>public.de_community_price() then raise exception 'price_changed';end if;
 if exists(select 1 from cp_private.payments where member=who and sent>now()-interval '1 minute') or (select count(*) from cp_private.payments where member=who and sent>now()-interval '1 hour')>=5 then raise exception 'slow';end if;
 insert into cp_private.payments(member,method,amount) values(who,'Snippe',coalesce(result,'2000')::integer) returning * into p;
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
commit;
