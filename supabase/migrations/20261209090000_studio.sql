-- ==================================================================
-- Studio : visuels pour Instagram et TikTok (carte des prestations, photos des clients).
--
-- • clientes.instagram : compte de la cliente, pour la citer sur la photo de sa pose
--   (le compte de l'atelier est déjà dans reglages_pro.instagram).
-- • studio_modeles : les modèles enregistrés par le pro (mise en page complète, sans les photos importées).
-- Les images sont fabriquées dans le navigateur : rien n'est envoyé au serveur à l'export.
-- Rejouable sans risque.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Compte Instagram des clientes
-- ------------------------------------------------------------------
alter table public.clientes add column if not exists instagram text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'clientes_instagram') then
    alter table public.clientes add constraint clientes_instagram check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');
  end if;
end $$;

-- ------------------------------------------------------------------
-- 2. Modèles enregistrés
-- ------------------------------------------------------------------
create table if not exists public.studio_modeles (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  nom text not null,
  type text not null,
  document jsonb not null,
  created_at timestamptz not null default now(),
  maj_at timestamptz not null default now(),
  constraint studio_modeles_nom check (char_length(btrim(nom)) between 1 and 60),
  constraint studio_modeles_type check (type in ('carte', 'photo')),
  constraint studio_modeles_document check (jsonb_typeof(document) = 'object' and pg_column_size(document) <= 100000)
);
create index if not exists studio_modeles_pro_idx on public.studio_modeles (pro_id, maj_at desc);

alter table public.studio_modeles enable row level security;
drop policy if exists "studio : mes modèles" on public.studio_modeles;
create policy "studio : mes modèles" on public.studio_modeles
  for all to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()))
  with check (pro_id in (select id from public.pros where user_id = auth.uid()));
revoke all on public.studio_modeles from anon;
grant select, insert, update, delete on public.studio_modeles to authenticated;

-- 40 modèles au plus par pro ; la date de mise à jour suit chaque modification.
create or replace function public.studio_modeles_controler()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.studio_modeles where pro_id = new.pro_id) >= 40 then
    raise exception 'trop_de_modeles' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' then
    new.pro_id := old.pro_id;
    new.created_at := old.created_at;
  end if;
  new.nom := btrim(new.nom);
  new.maj_at := now();
  return new;
end;
$$;

drop trigger if exists studio_modeles_controler on public.studio_modeles;
create trigger studio_modeles_controler
  before insert or update on public.studio_modeles
  for each row execute function public.studio_modeles_controler();

revoke all on function public.studio_modeles_controler() from public, anon, authenticated;
