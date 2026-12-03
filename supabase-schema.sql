create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'cliente' check (role in ('cliente', 'pro')),
  landing_page text not null default '/espace/agenda' check (landing_page in ('/', '/espace/agenda')),
  avatar_path text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.pros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  slug text not null unique,
  nom text not null,
  metier text not null default 'Prothésiste ongulaire',
  zone text not null default 'À configurer',
  ville text not null default 'À configurer',
  lieu text not null default 'salon' check (lieu in ('salon', 'domicile')),
  specialites text[] not null default '{}',
  bio text not null default '',
  horaires_label text not null default 'À configurer',
  politique_annulation text not null default 'Annulation gratuite jusqu''à 24 h avant le rendez-vous.',
  jours_ouverts smallint[] not null default '{1,2,3,4,5}',
  heure_ouverture smallint not null default 9 check (heure_ouverture between 0 and 23),
  heure_fermeture smallint not null default 18 check (heure_fermeture between 1 and 24),
  teinte text not null default '#7a2e4d',
  created_at timestamptz not null default now(),
  check (heure_ouverture < heure_fermeture)
);

create table if not exists public.prestations (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  categorie text not null default 'Sans catégorie',
  nom text not null,
  description text,
  duree_min smallint not null check (duree_min > 0),
  prix numeric(10,2) not null check (prix >= 0),
  created_at timestamptz not null default now()
);

alter table public.prestations
  add column if not exists categorie text not null default 'Sans catégorie';

create table if not exists public.categories_prestations (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  nom text not null,
  created_at timestamptz not null default now(),
  unique (pro_id, nom)
);

create table if not exists public.options_prestations (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  nom text not null,
  description text not null default '',
  prix_centimes integer not null check (prix_centimes >= 0),
  duree_minutes smallint not null default 0 check (duree_minutes >= 0),
  unite text not null default 'forfait' check (unite in ('forfait', 'ongle')),
  created_at timestamptz not null default now(),
  unique (pro_id, nom)
);

alter table public.options_prestations
  add column if not exists description text not null default '';

create table if not exists public.realisations (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  legende text not null default '',
  teinte text,
  nouveau boolean not null default false,
  storage_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.rendez_vous (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  cliente_nom text not null,
  cliente_email text not null,
  cliente_telephone text,
  prestation_id uuid references public.prestations(id) on delete set null,
  prestation_nom text not null,
  debut timestamptz not null,
  fin timestamptz not null,
  en_ligne boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  check (debut < fin),
  exclude using gist (pro_id with =, tstzrange(debut, fin, '[)') with &&)
);

create table if not exists public.indisponibilites (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  motif text not null,
  debut timestamptz not null,
  fin timestamptz not null,
  created_at timestamptz not null default now(),
  check (debut < fin)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    case when new.raw_user_meta_data ->> 'role' = 'pro' then 'pro' else 'cliente' end
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.pros enable row level security;
alter table public.prestations enable row level security;
alter table public.realisations enable row level security;
alter table public.rendez_vous enable row level security;
alter table public.indisponibilites enable row level security;
alter table public.categories_prestations enable row level security;
alter table public.options_prestations enable row level security;

create policy "profiles own record" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());
create policy "public pros read" on public.pros
  for select using (true);
create policy "pros manage own profile" on public.pros
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "public prestations read" on public.prestations
  for select using (true);
create policy "pros manage own prestations" on public.prestations
  for all using (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()));
create policy "pros manage own categories" on public.categories_prestations
  for all using (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()));
create policy "pros manage own options" on public.options_prestations
  for all using (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()));
create policy "public realisations read" on public.realisations
  for select using (true);
create policy "pros manage own realisations" on public.realisations
  for all using (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()));
create policy "pros read own appointments" on public.rendez_vous
  for select using (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()));
create policy "pros manage own unavailable periods" on public.indisponibilites
  for all using (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.pros p where p.id = pro_id and p.user_id = auth.uid()));

create or replace function public.get_creneaux_libres(
  p_pro_id uuid,
  p_date date,
  p_duree_min integer
)
returns table (heure text, libre boolean)
language sql
stable
security definer set search_path = public
as $$
  with pro as (
    select heure_ouverture, heure_fermeture, jours_ouverts
    from public.pros where id = p_pro_id
  ),
  slots as (
    select generate_series(
      p_date + (pro.heure_ouverture || ':00')::time,
      p_date + (pro.heure_fermeture || ':00')::time - make_interval(mins => p_duree_min),
      interval '30 minutes'
    ) as debut
    from pro
    where extract(dow from p_date)::smallint = any(pro.jours_ouverts)
  )
  select to_char(slots.debut, 'HH24:MI'),
    not exists (
      select 1 from public.rendez_vous r
      where r.pro_id = p_pro_id
        and tstzrange(r.debut, r.fin, '[)') &&
            tstzrange(slots.debut, slots.debut + make_interval(mins => p_duree_min), '[)')
    )
    and not exists (
      select 1 from public.indisponibilites i
      where i.pro_id = p_pro_id
        and tstzrange(i.debut, i.fin, '[)') &&
            tstzrange(slots.debut, slots.debut + make_interval(mins => p_duree_min), '[)')
    )
  from slots
  order by slots.debut;
$$;

create or replace function public.reserver_creneau(
  p_pro_id uuid,
  p_cliente_nom text,
  p_cliente_email text,
  p_cliente_telephone text,
  p_prestation_id uuid,
  p_debut timestamptz,
  p_fin timestamptz,
  p_note text,
  p_en_ligne boolean default true
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_nom text;
  v_id uuid;
begin
  select nom into v_nom from public.prestations
  where id = p_prestation_id and pro_id = p_pro_id;
  if v_nom is null then raise exception 'Prestation invalide'; end if;

  insert into public.rendez_vous (
    pro_id, cliente_nom, cliente_email, cliente_telephone,
    prestation_id, prestation_nom, debut, fin, en_ligne, note
  ) values (
    p_pro_id, p_cliente_nom, p_cliente_email, p_cliente_telephone,
    p_prestation_id, v_nom, p_debut, p_fin, p_en_ligne, p_note
  ) returning id into v_id;
  return v_id;
exception
  when exclusion_violation then
    raise exception 'Ce créneau vient d''être réservé.';
end;
$$;
