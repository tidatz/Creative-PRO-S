-- Apply only after backup and isolated review. No changes to shared Auth or collections.
begin;
create table cp_private.payouts(
 request_id uuid primary key, actor uuid not null, amount integer not null check(amount>0),
 channel text not null check(channel in ('mobile','bank')), suffix text not null check(suffix ~ '^[0-9]{4}$'),
 ref text unique, status text not null default 'review' check(status in ('review','pending','failed','completed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table cp_private.payouts enable row level security;
revoke all on cp_private.payouts from public,anon,authenticated;
create table cp_private.payout_limits(
 revision bigint generated always as identity primary key,
 actor uuid not null, limit_tzs integer not null check(limit_tzs>=0),
 changed_at timestamptz not null default clock_timestamp()
);
alter table cp_private.payout_limits enable row level security;
revoke all on cp_private.payout_limits from public,anon,authenticated;
create function public.de_payout(token text,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r cp_private.payouts; uid uuid:=auth.uid(); cap integer; rev bigint; used bigint; 
begin
 if not exists(select from cp_private.gateway where digest=sha256(convert_to(token,'UTF8')))
 or public.de_access() is not true or auth.jwt()->>'aal' is distinct from 'aal2'
 or not exists(select from auth.users u join cp_private.owners o on o.email=lower(u.email)
 join auth.sessions s on s.user_id=u.id where u.id=uid and u.deleted_at is null and u.email_confirmed_at is not null
 and s.id=(auth.jwt()->>'session_id')::uuid and s.created_at>now()-interval '10 minutes')
 then raise exception 'forbidden'; end if;
 if op in ('settings','save','claim') then
  perform pg_advisory_xact_lock(815713,8001);
  select revision,limit_tzs into rev,cap from cp_private.payout_limits order by revision desc limit 1;
  cap:=coalesce(cap,0);
  rev:=coalesce(rev,0);
  if op='save' then
   if (p->>'revision')::bigint is distinct from rev then raise exception 'stale'; end if;
   insert into cp_private.payout_limits(actor,limit_tzs) values(uid,(p->>'limit')::integer)
    returning revision,limit_tzs into rev,cap;
  end if;
  select coalesce(sum(amount),0) into used from cp_private.payouts
   where created_at>now()-interval '24 hours' and status<>'failed';
  if op<>'claim' then
   return jsonb_build_object('limit',cap,'revision',rev,'used',used,'remaining',greatest(0,cap-used));
  end if;
 end if;
 if op='list' then
  return coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from
  (select request_id,amount,channel,suffix,ref,status,created_at from cp_private.payouts where actor=uid order by created_at desc limit 20)t),'[]'::jsonb);
 elsif op='claim' then
  if cap=0 or exists(select from cp_private.payouts where status in ('review','pending') or created_at>now()-interval '1 minute')
   or used+(p->>'amount')::integer>cap
   then raise exception 'hold'; end if;
  insert into cp_private.payouts(request_id,actor,amount,channel,suffix)
  values ((p->>'id')::uuid,uid,(p->>'amount')::integer,p->>'channel',p->>'suffix') returning * into r;
 elsif op in ('get','bind','settle') then
  select * into strict r from cp_private.payouts where request_id=(p->>'id')::uuid and actor=uid for update;
  if op='bind' and r.status='review' and (p->>'ref') ~ '^[A-Za-z0-9_-]{5,100}$' then
   update cp_private.payouts set ref=p->>'ref',status='pending',updated_at=now() where request_id=r.request_id returning * into r;
  elsif op='settle' and r.status='pending' and r.ref=p->>'ref' and p->>'status' in ('completed','failed') then
   update cp_private.payouts set status=p->>'status',updated_at=now() where request_id=r.request_id returning * into r;
  end if;
 else raise exception 'invalid'; end if;
 return to_jsonb(r)-'actor';
end $$;
revoke all on function public.de_payout(text,text,jsonb) from public,anon;
grant execute on function public.de_payout(text,text,jsonb) to authenticated;
commit;
