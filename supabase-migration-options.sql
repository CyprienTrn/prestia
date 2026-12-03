-- Migration ciblée du catalogue d'options et compatibilité prestations.

create table if not exists public.options_prestations (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  nom text not null,
  description text not null default '',
  prix_centimes integer not null default 0 check (prix_centimes >= 0),
  duree_minutes smallint not null default 0 check (duree_minutes >= 0),
  unite text not null default 'forfait' check (unite in ('forfait', 'ongle')),
  created_at timestamptz not null default now(),
  unique (pro_id, nom)
);

alter table public.options_prestations enable row level security;

drop policy if exists "pros manage own options" on public.options_prestations;
create policy "pros manage own options"
on public.options_prestations
for all
using (exists (
  select 1 from public.pros p
  where p.id = pro_id and p.user_id = auth.uid()
))
with check (exists (
  select 1 from public.pros p
  where p.id = pro_id and p.user_id = auth.uid()
));

-- L'ancien schéma impose duree_min et prix. L'application utilise les colonnes
-- duree_minutes et prix_centimes.
alter table public.prestations
  add column if not exists categorie text not null default 'Sans catégorie',
  add column if not exists description text not null default '',
  add column if not exists duree_minutes smallint,
  add column if not exists prix_centimes integer,
  add column if not exists pause_minutes smallint not null default 0,
  add column if not exists visible boolean not null default true,
  add column if not exists ordre integer not null default 0,
  add column if not exists options jsonb not null default '[]'::jsonb,
  add column if not exists acompte_type text not null default 'aucun',
  add column if not exists acompte_valeur integer not null default 0,
  add column if not exists relance_semaines smallint,
  add column if not exists archivee boolean not null default false;

update public.prestations
set
  duree_minutes = coalesce(duree_minutes, duree_min),
  prix_centimes = coalesce(prix_centimes, round(prix * 100)::integer)
where duree_minutes is null or prix_centimes is null;

alter table public.prestations
  alter column duree_minutes set default 60,
  alter column duree_minutes set not null,
  alter column prix_centimes set default 0,
  alter column prix_centimes set not null,
  alter column duree_min drop not null,
  alter column prix drop not null;
