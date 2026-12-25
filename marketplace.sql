-- Additive marketplace candidate. Apply only in an isolated database first.
-- Existing cp_* community tables and payment gateway are not modified.
begin;
create schema de_market;
revoke all on schema de_market from public,anon,authenticated;
create table de_market.profiles(
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 2 and 60),
 creator boolean not null default false
);
create table de_market.courses(
 id uuid primary key default gen_random_uuid(),
 creator uuid not null references de_market.profiles,
 title text not null check(length(trim(title)) between 3 and 120),
 category text not null check(length(trim(category)) between 2 and 60),
 description text not null check(length(trim(description)) between 10 and 4000),
 price integer not null check(price between 500 and 10000000),
 status text not null default 'draft' check(status in ('draft','review','published')),
 created timestamptz not null default now()
);
create table de_market.lessons(
 id uuid primary key default gen_random_uuid(), course uuid not null references de_market.courses,
 position integer not null check(position between 1 and 100),
 title text not null check(length(trim(title)) between 2 and 120),
 body text not null check(length(trim(body)) between 1 and 50000),
 attachment text,
 unique(course,position)
);
create table de_market.sales(
 id uuid primary key default gen_random_uuid(), buyer uuid not null references de_market.profiles,
 course uuid not null references de_market.courses,
 creator uuid not null references de_market.profiles,
 reference text not null unique, amount integer not null check(amount>0),
 commission integer not null check(commission>=0 and commission<=amount),
 payment_fee integer check(payment_fee between 0 and amount),
 paid_at timestamptz not null default now(), reversed_at timestamptz, check(buyer<>creator)
);
create unique index de_market_active_sale on de_market.sales(buyer,course) where reversed_at is null;
create table de_market.progress(
 buyer uuid not null references de_market.profiles,
 lesson uuid not null references de_market.lessons,
 completed timestamptz not null default now(), primary key(buyer,lesson)
);
create table de_market.reviews(
 buyer uuid not null references de_market.profiles,
 course uuid not null references de_market.courses,
 stars integer not null check(stars between 1 and 5),
 message text not null check(length(trim(message)) between 3 and 600),
 approved boolean not null default false, primary key(buyer,course)
);
create table de_market.certificates(
 id uuid primary key default gen_random_uuid(),
 buyer uuid not null references de_market.profiles,
 course uuid not null references de_market.courses,
 issued timestamptz not null default now(), unique(buyer,course)
);
-- No default commission, no live charging until owner config and gateway approval.
create table de_market.settings(
 singleton boolean primary key default true check(singleton),
 commission_bps integer check(commission_bps between 0 and 10000)
);
insert into de_market.settings(singleton,commission_bps) values(true,2000);
revoke all on all tables in schema de_market from public,anon,authenticated;
alter table de_market.profiles enable row level security;
alter table de_market.courses enable row level security;
alter table de_market.lessons enable row level security;
alter table de_market.sales enable row level security;
alter table de_market.progress enable row level security;
alter table de_market.reviews enable row level security;
alter table de_market.certificates enable row level security;
alter table de_market.settings enable row level security;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('de-market-media','de-market-media',false,52428800,array['video/mp4','video/webm','application/pdf']);
create function public.de_market_file(op text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select cp_private.session_status()='ok' and path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](mp4|webm|pdf)$' and exists(
 select from de_market.courses c where c.id::text=split_part(path,'/',1) and (
 (op='upload' and c.creator=auth.uid() and c.status='draft') or
 (op='read' and (c.creator=auth.uid() or cp_private.is_admin(auth.uid()) or
 (exists(select from de_market.sales s where s.course=c.id and s.buyer=auth.uid() and s.reversed_at is null) and exists(select from de_market.lessons l where l.course=c.id and l.attachment=path)))) ))
$$;
revoke all on function public.de_market_file(text,text) from public,anon,authenticated;
grant execute on function public.de_market_file(text,text) to authenticated;
create policy de_market_media_insert on storage.objects for insert to authenticated with check(bucket_id='de-market-media' and public.de_market_file('upload',name));
create policy de_market_media_read on storage.objects for select to authenticated using(bucket_id='de-market-media' and public.de_market_file('read',name));

create function public.de_marketplace(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); p de_market.profiles; c de_market.courses;
 cid uuid; lid uuid; admin boolean:=false; total integer; done integer; cert uuid;
begin
 if op='catalog' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',mc.id,'title',mc.title,'category',mc.category,
 'description',mc.description,'price',mc.price,'creator',mp.name,'lessons',(select count(*) from de_market.lessons l where l.course=mc.id),
 'reviews',coalesce((select jsonb_agg(jsonb_build_object('stars',r.stars,'message',r.message,'name',rp.name)) from de_market.reviews r join de_market.profiles rp on rp.id=r.buyer where r.course=mc.id and r.approved and exists(select from de_market.sales ps where ps.buyer=r.buyer and ps.course=r.course and ps.reversed_at is null)),'[]'::jsonb)) order by mc.created desc)
 from de_market.courses mc join de_market.profiles mp on mp.id=mc.creator where mc.status='published'),'[]'::jsonb);
 end if;
 if uid is null then raise exception 'login_required';end if;
 if cp_private.session_status()<>'ok' then raise exception 'account_security_required';end if;
 admin:=cp_private.is_admin(uid);
 select * into p from de_market.profiles where id=uid;
 if op='profile' then
 if data->>'role' not in ('learner','creator') or data->>'role' is null then raise exception 'role_required';end if;
 insert into de_market.profiles as x(id,name,creator) values(uid,trim(data->>'name'),data->>'role'='creator')
 on conflict(id) do update set name=excluded.name,creator=x.creator or excluded.creator returning * into p;
 return to_jsonb(p);
 end if;
 if op='account' then
 return jsonb_build_object('profile',case when p.id is not null then to_jsonb(p) end,'admin',admin,'community',public.cp_active(),
 'learning',coalesce((select jsonb_agg(jsonb_build_object('id',mc.id,'title',mc.title,'price',ms.amount,'total',(select count(*) from de_market.lessons l where l.course=mc.id),
 'done',(select count(*) from de_market.progress g join de_market.lessons l on l.id=g.lesson where g.buyer=uid and l.course=mc.id),
 'certificate',(select id from de_market.certificates z where z.buyer=uid and z.course=mc.id))) from de_market.sales ms join de_market.courses mc on mc.id=ms.course where ms.buyer=uid and ms.reversed_at is null),'[]'::jsonb),
 'courses',case when p.creator then coalesce((select jsonb_agg(to_jsonb(mc)||jsonb_build_object('lesson_count',(select count(*) from de_market.lessons l where l.course=mc.id),'buyers',(select count(*) from de_market.sales s where s.course=mc.id and s.reversed_at is null),'earnings',(select coalesce(sum(s.amount-s.commission),0) from de_market.sales s where s.course=mc.id and s.reversed_at is null))) from de_market.courses mc where mc.creator=uid),'[]'::jsonb) else '[]'::jsonb end,
 'earnings',(select coalesce(sum(amount-commission),0) from de_market.sales where creator=uid and reversed_at is null));
 end if;
 if op='admin' then
 if not admin then raise exception 'forbidden';end if;
 return jsonb_build_object('courses',(select count(*) from de_market.courses),'creators',(select count(*) from de_market.profiles where creator),
 'learners',(select count(*) from de_market.profiles),'gross',(select coalesce(sum(amount),0) from de_market.sales where reversed_at is null),
 'commission',(select coalesce(sum(commission),0) from de_market.sales where reversed_at is null),
 'collection_fees',(select coalesce(sum(payment_fee),0) from de_market.sales where reversed_at is null),
 'platform_net',(select coalesce(sum(case when reversed_at is null then commission-payment_fee else -payment_fee end),0) from de_market.sales where payment_fee is not null),
 'unreconciled_sales',(select count(*) from de_market.sales where reversed_at is null and payment_fee is null),
 'reversed_sales',(select coalesce(sum(amount),0) from de_market.sales where reversed_at is not null),
 'unreconciled_orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'amount',o.amount,'reference',o.reference)) from de_market.orders o join de_market.sales s on s.reference=o.reference where s.reversed_at is null and s.payment_fee is null),'[]'::jsonb),
 'community_members',(select count(*) from cp_private.members where not blocked),
 'community_revenue',(select coalesce(sum(amount),0) from cp_private.payments where status='Imethibitishwa'),
 'review_queue',coalesce((select jsonb_agg(to_jsonb(mc)) from de_market.courses mc where mc.status='review'),'[]'::jsonb),
 'testimonials',coalesce((select jsonb_agg(to_jsonb(r)) from de_market.reviews r where not approved),'[]'::jsonb));
 end if;
 if p.id is null then raise exception 'profile_required';end if;
 if op='create' then
 if not p.creator then raise exception 'creator_required';end if;
 insert into de_market.courses(creator,title,category,description,price)
 values(uid,trim(data->>'title'),trim(data->>'category'),trim(data->>'description'),(data->>'price')::integer) returning id into cid;
 return to_jsonb(cid);
 end if;
 cid:=(data->>'course')::uuid;
 select * into c from de_market.courses mc where mc.id=cid for update;
 if c.id is null then raise exception 'course_missing';end if;
 if op='add_lesson' or op='submit' then
 if not p.creator or c.creator<>uid or c.status<>'draft' then raise exception 'forbidden';end if;
 if op='add_lesson' then
 if nullif(data->>'attachment','') is not null and (not public.de_market_file('upload',data->>'attachment') or split_part(data->>'attachment','/',1)<>cid::text or not exists(select from storage.objects where bucket_id='de-market-media' and name=data->>'attachment')) then raise exception 'invalid_attachment';end if;
 insert into de_market.lessons(course,position,title,body,attachment) values(cid,(select coalesce(max(position),0)+1 from de_market.lessons where course=cid),trim(data->>'title'),trim(data->>'body'),nullif(data->>'attachment','')) returning id into lid;
 return to_jsonb(lid);
 end if;
 if not exists(select from de_market.lessons where course=cid) then raise exception 'lesson_required';end if;
 update de_market.courses set status='review' where id=cid; return 'true';
 end if;
 if op='review_course' then
 if not admin or c.status<>'review' then raise exception 'forbidden';end if;
 return jsonb_build_object('title',c.title,'lessons',coalesce((select jsonb_agg(to_jsonb(l) order by position) from de_market.lessons l where l.course=cid),'[]'::jsonb));
 end if;
 if op='buyers' then
 if c.creator<>uid or not p.creator then raise exception 'forbidden';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('name',mp.name,'amount',ms.amount,'paid_at',ms.paid_at,
 'done',(select count(*) from de_market.progress g join de_market.lessons l on l.id=g.lesson where g.buyer=ms.buyer and l.course=cid),
 'total',(select count(*) from de_market.lessons where course=cid))) from de_market.sales ms join de_market.profiles mp on mp.id=ms.buyer where ms.course=cid and ms.reversed_at is null),'[]'::jsonb);
 end if;
 if op='publish' or op='return_draft' then
 if not admin or c.status<>'review' then raise exception 'forbidden';end if;
 update de_market.courses set status=case when op='publish' then 'published' else 'draft' end where id=cid; return 'true';
 end if;
 if op='approve_review' then
 if not admin then raise exception 'forbidden';end if;
 update de_market.reviews set approved=true where course=cid and buyer=(data->>'buyer')::uuid; return 'true';
 end if;
 if not exists(select from de_market.sales s where s.course=cid and s.buyer=uid and s.reversed_at is null) then raise exception 'purchase_required';end if;
 if op='learn' then
 return jsonb_build_object('title',c.title,'lessons',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('done',exists(select from de_market.progress g where g.lesson=l.id and g.buyer=uid)) order by position) from de_market.lessons l where l.course=cid),'[]'::jsonb));
 elsif op='complete' then
 lid:=(data->>'lesson')::uuid;
 if not exists(select from de_market.lessons where id=lid and course=cid) then raise exception 'lesson_missing';end if;
 insert into de_market.progress(buyer,lesson) values(uid,lid) on conflict do nothing;
 select count(*) into total from de_market.lessons where course=cid;
 select count(*) into done from de_market.progress g join de_market.lessons l on l.id=g.lesson where l.course=cid and g.buyer=uid;
 if total>0 and done=total then
 insert into de_market.certificates(buyer,course) values(uid,cid) on conflict(buyer,course) do nothing;
 select id into cert from de_market.certificates where buyer=uid and course=cid;
 end if;
 return jsonb_build_object('done',done,'total',total,'certificate',cert);
 elsif op='review' then
 insert into de_market.reviews(buyer,course,stars,message) values(uid,cid,(data->>'stars')::integer,trim(data->>'message'))
 on conflict(buyer,course) do update set stars=excluded.stars,message=excluded.message,approved=false;
 return 'true';
 end if;
 raise exception 'unknown_operation';
end $$;
revoke all on function public.de_marketplace(text,jsonb) from public,anon,authenticated;
grant execute on function public.de_marketplace(text,jsonb) to anon,authenticated;

commit;
