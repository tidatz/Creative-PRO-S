-- Apply after marketplace.sql. No changes to existing community tables.
begin;
create table de_market.orders(
 id uuid primary key default gen_random_uuid(), buyer uuid not null references de_market.profiles,
 course uuid not null references de_market.courses, creator uuid not null references de_market.profiles,
 amount integer not null check(amount>=500), commission integer not null check(commission between 0 and amount),
 phone text not null check(phone ~ '^255[67][0-9]{8}$'), reference text unique,
 status text not null default 'pending' check(status in ('pending','completed','failed','expired','voided','reversed')),
 created timestamptz not null default now(), check(buyer<>creator)
);
create unique index one_pending_course_order on de_market.orders(buyer,course) where status='pending';
create table de_market.withdrawals(
 id uuid primary key default gen_random_uuid(), owner uuid not null references auth.users,
 scope text not null check(scope in ('creator','platform')), amount integer not null check(amount>=5000),
 phone text not null check(phone ~ '^255[67][0-9]{8}$'), recipient text not null check(length(recipient) between 2 and 100),
 status text not null default 'pending' check(status in ('pending','processing','completed','failed','reversed')),
 reference text unique, fee_reserved integer not null check(fee_reserved>=0), fee_actual integer check(fee_actual>=0), attempted_at timestamptz, created timestamptz not null default now()
);
revoke all on de_market.orders,de_market.withdrawals from public,anon,authenticated;
alter table de_market.orders enable row level security;
alter table de_market.withdrawals enable row level security;
create function de_market.is_owner(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join cp_private.owners o on o.email=lower(u.email) where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null)
$$;
create function de_market.balance(uid uuid, kind text) returns bigint language sql stable security definer set search_path='' as $$
 select (case when kind='platform' then (select coalesce(sum(case when reversed_at is null then commission-payment_fee else -payment_fee end),0) from de_market.sales where payment_fee is not null)
 else (select coalesce(sum(amount-commission),0) from de_market.sales where creator=uid and reversed_at is null and payment_fee is not null) end)
 - (select coalesce(sum(case when status in ('pending','processing','completed') then amount+coalesce(fee_actual,fee_reserved) else coalesce(fee_actual,0) end),0) from de_market.withdrawals where scope=kind and (kind='platform' or owner=uid))
$$;
create function public.de_market_wallet(op text, data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); kind text:=coalesce(data->>'scope','creator'); w de_market.withdrawals; amt integer;
begin
 if uid is null or cp_private.session_status()<>'ok' then raise exception 'account_security_required';end if;
 if kind not in ('creator','platform') or (kind='platform' and not de_market.is_owner(uid)) or (kind='creator' and not exists(select from de_market.profiles where id=uid and creator)) then raise exception 'forbidden';end if;
 if op='read' then return jsonb_build_object('balance',de_market.balance(uid,kind),'withdrawals',coalesce((select jsonb_agg(jsonb_build_object('id',id,'amount',amount,'fee',coalesce(fee_actual,fee_reserved),'status',status,'created',created,'reference',reference,'can_cancel',status='pending' and attempted_at is null) order by created desc) from de_market.withdrawals where scope=kind and (kind='platform' or owner=uid)),'[]'));end if;
 if op='cancel_unsubmitted' then
 if coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then raise exception 'payout_mfa_required';end if;
 update de_market.withdrawals set status='failed',fee_actual=0 where id=(data->>'id')::uuid and owner=uid and scope=kind and status='pending' and attempted_at is null returning * into w;
 if w.id is null then raise exception 'cannot_cancel';end if;
 return to_jsonb(w.id);
 end if;
 if op='authorize' then
 if coalesce(auth.jwt()->>'aal','aal1')<>'aal2' then raise exception 'payout_mfa_required';end if;
 return jsonb_build_object('authorized',true);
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
 if op='payout_reserve' then
 if uid is null or oid is null or data->>'scope' not in ('creator','platform') or (data->>'scope'='platform' and not de_market.is_owner(uid)) or (data->>'scope'='creator' and not exists(select from de_market.profiles where id=uid and creator)) then raise exception 'forbidden';end if;
 perform pg_advisory_xact_lock(hashtextextended(case when data->>'scope'='platform' then 'de-market-platform' else 'de-market-creator-'||uid::text end,0));
 select * into w from de_market.withdrawals where id=oid for update;
 if w.id is not null then
 if w.owner<>uid or w.scope<>data->>'scope' or w.amount<>(data->>'amount')::integer or w.phone<>data->>'phone' or w.recipient<>trim(data->>'recipient') then raise exception 'invalid_retry';end if;
 return to_jsonb(w);
 end if;
 if (data->>'amount')::integer<5000 or (data->>'fee')::integer<0 or (data->>'amount')::bigint+(data->>'fee')::bigint>de_market.balance(uid,data->>'scope') then raise exception 'insufficient_balance';end if;
 insert into de_market.withdrawals(id,owner,scope,amount,fee_reserved,phone,recipient) values(oid,uid,data->>'scope',(data->>'amount')::integer,(data->>'fee')::integer,data->>'phone',trim(data->>'recipient')) returning * into w;
 return to_jsonb(w);
 end if;
 if op='reference' then
 if ref is null or ref !~ '^[a-zA-Z0-9_-]{5,100}$' then raise exception 'invalid_reference';end if;
 if data->>'kind'='payout' then select * into w from de_market.withdrawals where reference=ref;return to_jsonb(w.id);end if;
 select * into o from de_market.orders where reference=ref;return to_jsonb(o.id);
 end if;
 if op='reserve' then
 perform pg_advisory_xact_lock(hashtextextended('de-market-order-'||uid::text,0));
 select * into c from de_market.courses where id=cid for update;
 if uid is null or c.id is null or c.status<>'published' or c.creator=uid or not exists(select from de_market.profiles where id=uid) or exists(select from de_market.sales where buyer=uid and course=cid and reversed_at is null) then raise exception 'invalid_order';end if;
 select * into o from de_market.orders where buyer=uid and course=cid and status='pending' for update;
 if o.id is not null then return to_jsonb(o);end if;
 if (data->>'expected_amount')::integer is distinct from c.price then raise exception 'price_changed';end if;
 if (select count(*) from de_market.orders where buyer=uid and created>now()-interval '1 hour')>=10 or exists(select from de_market.orders where buyer=uid and created>now()-interval '15 seconds') then raise exception 'slow';end if;
 select commission_bps into bps from de_market.settings where singleton;
 insert into de_market.orders(buyer,course,creator,amount,commission,phone) values(uid,cid,c.creator,c.price,floor(c.price::numeric*bps/10000)::integer,data->>'phone') returning * into o;
 return to_jsonb(o);
 end if;
 if op in ('order','payment') then
 select * into o from de_market.orders where id=oid for update;
 if o.id is null or (uid is not null and o.buyer<>uid) then raise exception 'forbidden';end if;
 if op='order' then return to_jsonb(o);end if;
 if ref is null or ref !~ '^[a-zA-Z0-9_-]{5,100}$' or (o.reference is not null and o.reference<>ref) or (data->>'amount')::integer is distinct from o.amount or result not in ('pending','completed','failed','expired','voided','reversed') then raise exception 'invalid_payment';end if;
 if o.status='completed' and result='reversed' then
 update de_market.sales set reversed_at=now() where reference=ref and reversed_at is null;
 update de_market.reviews set approved=false where buyer=o.buyer and course=o.course;
 update de_market.orders set status='reversed' where id=o.id returning * into o;
 return to_jsonb(o);
 end if;
 if o.status='completed' then
 if result='completed' and data->>'fee' is not null then
 update de_market.sales set payment_fee=(data->>'fee')::integer where reference=ref and payment_fee is null;
 end if;
 return to_jsonb(o);
 end if;
 if o.status='reversed' then return to_jsonb(o);end if;
 if result='reversed' and o.status='pending' then
 update de_market.orders set reference=ref,status='reversed' where id=o.id returning * into o;
 return to_jsonb(o);
 end if;
 if o.status<>'pending' and o.status<>result then raise exception 'terminal_order';end if;
 if result='completed' then
 insert into de_market.sales(buyer,course,creator,reference,amount,commission,payment_fee) values(o.buyer,o.course,o.creator,ref,o.amount,o.commission,(data->>'fee')::integer);
 end if;
 update de_market.orders set reference=ref,status=result where id=o.id returning * into o;
 return to_jsonb(o);
 end if;
 if op in ('withdrawal','payout','payout_start') then
 select * into w from de_market.withdrawals where id=oid for update;
 if w.id is null or (uid is not null and w.owner<>uid) then raise exception 'forbidden';end if;
 if op='withdrawal' then return to_jsonb(w);end if;
 if op='payout_start' then
 if uid is null or w.status not in ('pending','processing') or w.reference is not null then raise exception 'invalid_payout';end if;
 update de_market.withdrawals set attempted_at=coalesce(attempted_at,now()) where id=w.id returning * into w;
 return to_jsonb(w);
 end if;
 if ref is null or ref !~ '^[a-zA-Z0-9_-]{5,100}$' or (w.reference is not null and w.reference<>ref) or (data->>'amount')::integer is distinct from w.amount or result not in ('processing','completed','failed','reversed') then raise exception 'invalid_payout';end if;
 if w.status='completed' and result='reversed' then
 update de_market.withdrawals set status='reversed' where id=w.id returning * into w;
 return to_jsonb(w);
 end if;
 if w.status in ('completed','failed','reversed') then return to_jsonb(w);end if;
 if result='reversed' then raise exception 'invalid_payout';end if;
 update de_market.withdrawals set reference=ref,status=result,fee_actual=coalesce((data->>'fee')::integer,fee_actual) where id=w.id returning * into w;
 return to_jsonb(w);
 end if;
 raise exception 'unknown_operation';
end $$;
revoke all on function public.de_market_gateway(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.de_market_gateway(text,text,jsonb) to anon;
commit;
