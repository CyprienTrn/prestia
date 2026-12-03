alter table public.profiles
  add column if not exists landing_page text not null default '/espace/agenda';

alter table public.profiles
  drop constraint if exists profiles_landing_page_check;

alter table public.profiles
  add constraint profiles_landing_page_check
  check (landing_page in ('/', '/espace/agenda'));

alter table public.profiles
  add column if not exists avatar_path text not null default '';

insert into storage.buckets (id, name, public)
values ('portfolio', 'portfolio', true)
on conflict (id) do update set public = true;

drop policy if exists "account photos insert own" on storage.objects;
create policy "account photos insert own"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'comptes'
  and (storage.foldername(name))[2] = auth.uid()::text
);

drop policy if exists "account photos update own" on storage.objects;
create policy "account photos update own"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'comptes'
  and (storage.foldername(name))[2] = auth.uid()::text
)
with check (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'comptes'
  and (storage.foldername(name))[2] = auth.uid()::text
);

drop policy if exists "account photos delete own" on storage.objects;
create policy "account photos delete own"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'comptes'
  and (storage.foldername(name))[2] = auth.uid()::text
);

drop policy if exists "account photos public read" on storage.objects;
create policy "account photos public read"
on storage.objects
for select
to public
using (
  bucket_id = 'portfolio'
  and (storage.foldername(name))[1] = 'comptes'
);
