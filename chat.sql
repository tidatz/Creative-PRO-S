-- Digital Elites community. Install once after the 3.8 security migration.
alter table public.cp_messages
 add column reply_to bigint references public.cp_messages(id) on delete set null,
 add column attachment text unique,
 add column filename text,
 add column choices jsonb,
 add column revision integer not null default 0;
create index de_reply on public.cp_messages(reply_to);
create table cp_private.de_votes(
 msg bigint references public.cp_messages on delete cascade,
 voter uuid references cp_private.members on delete cascade,
 choice integer not null,primary key(msg,voter));
create table cp_private.de_peers(
 member uuid unique not null references cp_private.members on delete cascade,
 peer uuid primary key, video boolean not null, seen timestamptz not null default now());
create table cp_private.de_signals(
 src uuid references cp_private.de_peers(peer) on delete cascade,
 dst uuid references cp_private.de_peers(peer) on delete cascade,
 payload jsonb not null, created timestamptz default now(), primary key(src,dst));
revoke all on cp_private.de_votes,cp_private.de_peers,cp_private.de_signals from public,anon,authenticated;
alter table cp_private.de_votes enable row level security;
alter table cp_private.de_peers enable row level security;
alter table cp_private.de_signals enable row level security;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('de-chat','de-chat',false,52428800,array['application/octet-stream']);
create policy de_chat_upload on storage.objects for insert to authenticated
 with check (bucket_id='de-chat' and public.cp_active() and split_part(name,'/',1)=auth.uid()::text and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}$');
create policy de_chat_read on storage.objects for select to authenticated
 using (bucket_id='de-chat' and public.cp_active() and
 (split_part(name,'/',1)=auth.uid()::text or exists(select from public.cp_messages m where m.attachment=objects.name)));
create policy de_chat_discard on storage.objects for delete to authenticated
 using (bucket_id='de-chat' and public.cp_active() and split_part(name,'/',1)=auth.uid()::text and
 not exists(select from public.cp_messages m where m.attachment=objects.name));
create function public.de_chat(op text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); mid bigint; opt integer; item public.cp_messages;
 path text:=data->>'attachment'; opts jsonb:=data->'choices'; pid uuid; dest uuid;
begin
 if uid is null or not public.cp_active() then raise exception 'inactive'; end if;
 if op='post' then
   perform 1 from cp_private.members where id=uid for update;
   if exists(select from public.cp_messages where sender=uid and sent>clock_timestamp()-interval '1 second') then raise exception 'slow'; end if;
   if path is not null and (opts is not null or split_part(path,'/',1)<>uid::text or
     coalesce(length(data->>'filename'),0) not between 1 and 180 or
     not exists(select from storage.objects where bucket_id='de-chat' and name=path)) then raise exception 'invalid_file';end if;
   if opts is not null and (jsonb_typeof(opts)<>'array' or jsonb_array_length(opts) not between 2 and 8 or
     exists(select from jsonb_array_elements(opts) v where jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 1 and 90)
     or (select count(distinct lower(trim(v))) from jsonb_array_elements_text(opts) v)<>jsonb_array_length(opts))
     then raise exception 'invalid_poll';end if;
   insert into public.cp_messages(sender,name,body,reply_to,attachment,filename,choices)
   select uid,name,trim(data->>'body'),(data->>'reply')::bigint,path,case when path is not null then data->>'filename' end,opts from cp_private.members where id=uid returning id into mid;
   return to_jsonb(mid);
 elsif op='vote' then
   mid:=(data->>'id')::bigint;opt:=(data->>'choice')::integer;
   select * into item from public.cp_messages where id=mid for update;
   if item.choices is null or opt is null or opt<0 or opt>=jsonb_array_length(item.choices) then raise exception 'invalid_vote';end if;
   insert into cp_private.de_votes values(mid,uid,opt) on conflict(msg,voter) do update set choice=excluded.choice where de_votes.choice<>excluded.choice;
   if found then update public.cp_messages set revision=revision+1 where id=mid;end if;
   return 'true';
 elsif op='results' then
   return coalesce((select jsonb_object_agg(msg,summary) from (
     select msg,jsonb_build_object('mine',max(choice) filter(where voter=uid),'counts',jsonb_object_agg(choice,n)) summary from
     (select msg,choice,voter,count(*) over(partition by msg,choice) n from cp_private.de_votes
      where msg in (select v::bigint from jsonb_array_elements_text(data->'ids') v limit 100)) a group by msg) b),'{}');
 end if;
 if op not in ('join','leave','pulse','signal','room') then raise exception 'invalid_chat';end if;
 pid:=(data->>'peer')::uuid;
 if op='room' then
   delete from cp_private.de_peers where seen<now()-interval '40 seconds';
 end if;
 if op='join' then
   perform pg_advisory_xact_lock(5820359);
   delete from cp_private.de_peers where seen<now()-interval '40 seconds' or member=uid;
   if (select count(*) from cp_private.de_peers)>=6 then raise exception 'room_full';end if;
   insert into cp_private.de_peers(member,peer,video) values(uid,pid,coalesce((data->>'video')::boolean,false));
 elsif op='leave' then
   delete from cp_private.de_peers where member=uid and peer=pid;return 'true';
 elsif op in ('pulse','signal') then
   update cp_private.de_peers set seen=now(),video=coalesce((data->>'video')::boolean,video) where member=uid and peer=pid and seen>now()-interval '40 seconds';
   if not found then raise exception 'call_ended';end if;
   if op='pulse' then
     delete from cp_private.de_signals where dst=pid and created<=now()-interval '45 seconds';
   end if;
   if op='signal' then
     dest:=(data->>'to')::uuid;
     if pid=dest or coalesce(length(data#>>'{payload,sdp}'),0)=0 or length(data->>'payload')>64000 or data#>>'{payload,type}' not in ('offer','answer') then raise exception 'invalid_signal';end if;
     insert into cp_private.de_signals(src,dst,payload) values(pid,dest,data->'payload') on conflict do nothing;
     return 'true';
   end if;
 end if;
 return jsonb_build_object('peers',coalesce((select jsonb_agg(jsonb_build_object('id',p.peer,'name',m.name,'video',p.video))
 from cp_private.de_peers p join cp_private.members m on p.member=m.id where p.seen>now()-interval '40 seconds' and not m.blocked),'[]'),
 'signals',case when op='pulse' then coalesce((select jsonb_object_agg(src,payload) from cp_private.de_signals where dst=pid and created>now()-interval '45 seconds'),'{}') else '{}'::jsonb end);
end $$;
revoke all on function public.de_chat(text,jsonb) from public,anon;
grant execute on function public.de_chat(text,jsonb) to authenticated;
