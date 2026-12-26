-- Only the designated public course artwork. Never expose lesson covers, chat or recordings.
create function public.de_cover(lesson bigint) returns text
language sql stable security definer set search_path='' as $$
 select s.course_cover from cp_private.sessions s
 where s.id=lesson and s.id=2 and lower(s.series)='vibe coding' and s.replay
 and s.course_cover ~ '^[a-f0-9-]{36}[.](jpg|jpeg|png|webp)$'
$$;
revoke all on function public.de_cover(bigint) from public;
grant execute on function public.de_cover(bigint) to anon, authenticated;
create policy de_catalog_cover on storage.objects for select to anon,authenticated
using (bucket_id='de-recordings' and name=(select public.de_cover(2))
 and metadata->>'mimetype' in ('image/jpeg','image/webp','image/png'));
