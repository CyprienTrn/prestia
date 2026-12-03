-- Découverte de l'espace pro : progression des visites guidées et astuces déjà lues.
-- Une ligne par compte, lisible et modifiable par son seul propriétaire.
-- Rejouable sans erreur.

create table if not exists public.decouverte (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  proposee_at timestamptz,
  mode text,
  etape integer not null default 0,
  terminee_at timestamptz,
  astuces_vues text[] not null default '{}',
  astuces_auto boolean not null default true,
  maj_at timestamptz not null default now(),
  constraint decouverte_mode check (mode is null or mode in ('complete', 'express')),
  constraint decouverte_etape check (etape between 0 and 100),
  constraint decouverte_astuces check (cardinality(astuces_vues) <= 300)
);

alter table public.decouverte enable row level security;

drop policy if exists "Chacun lit sa découverte" on public.decouverte;
create policy "Chacun lit sa découverte" on public.decouverte
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Chacun crée sa découverte" on public.decouverte;
create policy "Chacun crée sa découverte" on public.decouverte
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Chacun modifie sa découverte" on public.decouverte;
create policy "Chacun modifie sa découverte" on public.decouverte
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.decouverte from anon;
grant select, insert, update on public.decouverte to authenticated;

create or replace function public.decouverte_maj_at()
returns trigger
language plpgsql
as $$
begin
  new.maj_at := now();
  return new;
end;
$$;

drop trigger if exists decouverte_maj_at on public.decouverte;
create trigger decouverte_maj_at before update on public.decouverte
  for each row execute function public.decouverte_maj_at();
