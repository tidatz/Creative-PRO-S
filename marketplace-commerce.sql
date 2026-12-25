-- Apply after marketplace.sql. No changes to existing community tables.
begin;
create table de_market.orders(
 id uuid primary key default gen_random_uuid(), buyer uuid not null references de_market.profiles,
 course uuid not null references de_market.courses, creator uuid not null references de_market.profiles,
 amount integer not null check(amount>=500), commission integer not null check(commission between 0 and amount),
 phone text not null check(phone ~ '^255[67][0-9]{8}$'), reference text unique,
 status text not null default 'pending' check(status in ('pending','completed','failed','expired','voided')),
 created timestamptz not null default now(), check(buyer<>creator)
);
create unique index one_pending_course_order on de_market.orders(buyer,course) where status='pending';
create table de_market.withdrawals(
 id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users,
 scope text not null check(scope in ('creator','platform')), amount integer not null check(amount>=500),
 phone text not null check(phone ~ '^255[67][0-9]{8}$'), recipient text not null check(length(recipient) between 2 and 100),
 status text not null default 'pending' check(status in ('pending','processing','completed','failed')),
 reference text unique, created timestamptz not null default now()
);
revoke all on de_market.orders,de_market.withdrawals from public,anon,authenticated;
alter table de_market.orders enable row level security;
alter table de_market.withdrawals enable row level security;
create function de_market.is_owner(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join cp_private.owners o on o.email=lower(u.email) where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null)
$$;
create function de_market.balance(uid uuid, kind text) returns bigint language sql stable security definer set search_path='' as $$
 select (case when kind='platform' then (select coalesce(sum(commission),0) from de_market.sales)
 else (select coalesce(sum(amount-commission),0) from de_market.sales where creator=uid) end)
 - (select coalesce(sum(amount),0) from de_market.withdrawals where scope=kind and (kind='platform' or owner=uid) and status in ('pending','processing','completed'))
$$;
create function public.de_market_wallet(op text, data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); kind text:=coalesce(data->>'scope','creator'); w de_market.withdrawals; amt integer;
begin
 if uid is null or cp_private.session_status()<>'ok' then raise exception 'account_security_required';end if;
 if kind not in ('creator','platform') or (kind='platform' and not de_market.is_owner(uid)) or (kind='creator' and not exists(select from de_market.profiles where id=uid and creator)) then raise exception 'forbidden';end if;
 if op='read' then return jsonb_build_object('balance',de_market.balance(uid,kind),'withdrawals',coalesce((select jsonb_agg(jsonb_build_object('id',id,'amount',amount,'status',status,'created',created,'reference',reference) order by created desc) from de_market.withdrawals where scope=kind and (kind='platform' or owner=uid)),'[]'));end if;
 if op='request' then
 if coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then raise exception 'payout_mfa_required';end if;
 -- Serialize across owners for platform, per creator otherwise.
 perform pg_advisory_xact_lock(hashtextextended(case when kind='platform' then 'de-market-platform' else 'de-market-creator-'||uid::text end,0));
 amt:=(data->>'amount')::integer;
 if amt is null or amt<500 or amt>de_market.balance(uid,kind) then raise exception 'insufficient_balance';end if;
 insert into de_market.withdrawals(owner,scope,amount,phone,recipient) values(uid,kind,amt,data->>'phone',trim(data->>'recipient')) returning * into w;
 return to_jsonb(w.id);
 end if;
 raise exception 'unknown_operation';
end $$;
revoke all on function public.de_market_wallet(text,jsonb) from public,anon,authenticated;
grant execute on function public.de_market_wallet(text,jsonb) to authenticated;
-- Authentication and session validation happen in a separate user-authorized RPC before the server calls this gateway.
create function public.de_market_gateway(token text,op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=(data->>'who')::uuid; oid uuid:=(data->>'id')::uuid; cid uuid:=(data->>'course')::uuid;
 o de_market.orders; c de_market.courses; w de_market.withdrawals; ref text:=data->>'reference'; result text:=data->>'status'; bps integer;
begin
 if token is null or not exists(select from cp_private.gateway where digest=sha256(convert_to(token,'UTF8'))) then raise exception 'forbidden';end if;
 if op='reserve' then
 select * into c from de_market.courses where id=cid for update;
 if uid is null or c.id is null or c.status<>'published' or c.creator=uid or not exists(select from de_market.profiles where id=uid) or exists(select from de_market.sales where buyer=uid and course=cid) then raise exception 'invalid_order';end if;
 select * into o from de_market.orders where buyer=uid and course=cid and status='pending' for update;
 if o.id is not null then return to_jsonb(o);end if;
 if (data->>'expected_amount')::integer is distinct from c.price then raise exception 'price_changed';end if;
 select commission_bps into bps from de_market.settings where singleton;
 insert into de_market.orders(buyer,course,creator,amount,commission,phone) values(uid,cid,c.creator,c.price,floor(c.price::numeric*bps/10000)::integer,data->>'phone') returning * into o;
 return to_jsonb(o);
 end if;
 if op in ('order','payment') then
 select * into o from de_market.orders where id=oid for update;
 if o.id is null or (uid is not null and o.buyer<>uid) then raise exception 'forbidden';end if;
 if op='order' then return to_jsonb(o);end if;
 if ref is null or ref !~ '^[a-zA-Z0-9_-]{5,100}$' or (o.reference is not null and o.reference<>ref) or (data->>'amount')::integer is distinct from o.amount or result not in ('pending','completed','failed','expired','voided') then raise exception 'invalid_payment';end if;
 if o.status='completed' then return to_jsonb(o);end if;
 if o.status<>'pending' and o.status<>result then raise exception 'terminal_order';end if;
 if result='completed' then
 insert into de_market.sales(buyer,course,creator,reference,amount,commission) values(o.buyer,o.course,o.creator,ref,o.amount,o.commission);
 end if;
 update de_market.orders set reference=ref,status=result where id=o.id returning * into o;
 return to_jsonb(o);
 end if;
 if op in ('withdrawal','payout') then
 select * into w from de_market.withdrawals where id=oid for update;
 if w.id is null or (uid is not null and w.owner<>uid) then raise exception 'forbidden';end if;
 if op='withdrawal' then return to_jsonb(w);end if;
 if ref is null or ref !~ '^[a-zA-Z0-9_-]{5,100}$' or (w.reference is not null and w.reference<>ref) or (data->>'amount')::integer is distinct from w.amount or result not in ('processing','completed','failed') then raise exception 'invalid_payout';end if;
 if w.status in ('completed','failed') then return to_jsonb(w);end if;
 update de_market.withdrawals set reference=ref,status=result where id=w.id returning * into w;
 return to_jsonb(w);
 end if;
 raise exception 'unknown_operation';
end $$;
revoke all on function public.de_market_gateway(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.de_market_gateway(text,text,jsonb) to anon;
commit;
