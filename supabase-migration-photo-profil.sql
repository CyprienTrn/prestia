-- Ajout ciblé de la photo de profil publique.
alter table public.reglages_pro
  add column if not exists photo_profil_path text not null default '';

drop policy if exists "pros upload profile photos" on storage.objects;
create policy "pros upload profile photos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'profils'
  and exists (
    select 1
    from public.pros
    where id = ((storage.foldername(name))[2])::uuid
      and user_id = auth.uid()
  )
);

drop policy if exists "pros delete profile photos" on storage.objects;
create policy "pros delete profile photos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'profils'
  and exists (
    select 1
    from public.pros
    where id = ((storage.foldername(name))[2])::uuid
      and user_id = auth.uid()
  )
);

create or replace function public.photo_profil_publique(p_slug text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.photo_profil_path
  from public.reglages_pro r
  join public.pros p on p.id = r.pro_id
  where p.slug = p_slug
  limit 1;
$$;
