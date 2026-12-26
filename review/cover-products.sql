-- Run after course products are available.
create or replace function public.de_cover(lesson bigint) returns text
language sql stable security definer set search_path='' as $$
 select s.course_cover from cp_private.sessions s join cp_private.products p on s.product=p.id
 where p.id=lesson and p.published and s.replay
 and s.course_cover ~ '^[a-f0-9-]{36}[.](jpg|jpeg|png|webp)$'
 order by s.part,s.id limit 1
$$;
create function public.de_is_catalog_art(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from cp_private.products p where p.published and public.de_cover(p.id)=path)
$$;
revoke all on function public.de_is_catalog_art(text) from public;
grant execute on function public.de_is_catalog_art(text) to anon,authenticated;
alter policy de_catalog_cover on storage.objects using (bucket_id='de-recordings'
 and metadata->>'mimetype' in ('image/jpeg','image/webp','image/png')
 and public.de_is_catalog_art(name));
