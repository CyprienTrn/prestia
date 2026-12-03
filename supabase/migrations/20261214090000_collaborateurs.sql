-- ==================================================================
-- Équipe : collaborateurs, horaires par personne, réservation par personne
-- et espace en lecture pour chaque collaborateur.
--
-- Principes
--   * Le titulaire du compte est lui-même une ligne de l'équipe (titulaire = true) :
--     chaque rendez-vous appartient à une personne, le titulaire par défaut.
--   * Formule Essentiel : 3 personnes actives au plus, titulaire compris. Signature : sans limite.
--     Après un retour en Essentiel, les personnes en trop restent enregistrées mais sont « suspendues »
--     (ni réservables, ni accès) : equipe_en_service() fait foi.
--   * Horaires d'une personne : les siens (horaires_semaine) ou ceux du salon (null).
--     Exceptions : collaborateur_id null = tout le salon, sinon la personne seule.
--   * Un collaborateur se connecte avec son propre compte (invitation par lien),
--     et ne lit que ses rendez-vous et les fiches des clients qu'il reçoit.
--
-- Dépend de : réservation (20261129090000), widget (20261208090000), e-mails et support,
-- page Signature (formule_active).
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------------
create table if not exists public.collaborateurs (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  prenom text not null,
  nom text not null default '',
  email text,
  couleur text not null default '#7A2E4D',
  titulaire boolean not null default false,
  actif boolean not null default true,
  reservable boolean not null default true,
  toutes_prestations boolean not null default true,
  horaires_semaine jsonb,
  ordre integer not null default 0,
  invitation_cle text unique,
  invitation_expire_le timestamptz,
  rejoint_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collaborateurs_prenom check (char_length(prenom) between 1 and 60),
  constraint collaborateurs_nom check (char_length(nom) <= 60),
  constraint collaborateurs_email check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  constraint collaborateurs_couleur check (couleur ~ '^#[0-9A-Fa-f]{6}$'),
  constraint collaborateurs_titulaire_actif check (not titulaire or actif),
  constraint collaborateurs_titulaire_sans_compte check (not titulaire or user_id is null),
  constraint collaborateurs_horaires check (horaires_semaine is null or jsonb_typeof(horaires_semaine) = 'object')
);
create unique index if not exists collaborateurs_un_titulaire on public.collaborateurs (pro_id) where titulaire;
create unique index if not exists collaborateurs_un_compte on public.collaborateurs (user_id) where user_id is not null;
create index if not exists collaborateurs_pro_idx on public.collaborateurs (pro_id, ordre);

-- Prestations réalisées par une personne (utilisé quand toutes_prestations = false).
create table if not exists public.collaborateur_prestations (
  collaborateur_id uuid not null references public.collaborateurs(id) on delete cascade,
  prestation_id uuid not null references public.prestations(id) on delete cascade,
  primary key (collaborateur_id, prestation_id)
);

alter table public.rendez_vous add column if not exists collaborateur_id uuid references public.collaborateurs(id) on delete set null;
create index if not exists rendez_vous_collaborateur_idx on public.rendez_vous (collaborateur_id, debut);

alter table public.exceptions_planning add column if not exists collaborateur_id uuid references public.collaborateurs(id) on delete cascade;
create index if not exists exceptions_planning_collaborateur_idx on public.exceptions_planning (collaborateur_id) where collaborateur_id is not null;

-- ------------------------------------------------------------------
-- 2. Titulaire : une ligne par professionnel, créée à l'inscription et pour l'existant
-- ------------------------------------------------------------------
create or replace function public.equipe_prenom_titulaire(p_pro_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select left(coalesce(
    nullif(split_part(btrim((select pr.full_name from public.profiles pr where pr.id = p.user_id)), ' ', 1), ''),
    'Titulaire'
  ), 60)
  from public.pros p where p.id = p_pro_id;
$$;

create or replace function public.equipe_creer_titulaire()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.collaborateurs (pro_id, prenom, titulaire, ordre)
  values (new.id, coalesce(public.equipe_prenom_titulaire(new.id), 'Titulaire'), true, 0)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists pros_creer_titulaire on public.pros;
create trigger pros_creer_titulaire
  after insert on public.pros
  for each row execute function public.equipe_creer_titulaire();

insert into public.collaborateurs (pro_id, prenom, titulaire, ordre)
select p.id, coalesce(public.equipe_prenom_titulaire(p.id), 'Titulaire'), true, 0
from public.pros p
where not exists (select 1 from public.collaborateurs c where c.pro_id = p.id and c.titulaire);

create or replace function public.equipe_titulaire(p_pro_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.collaborateurs where pro_id = p_pro_id and titulaire limit 1;
$$;

-- Les rendez-vous existants sont ceux du titulaire.
update public.rendez_vous r
set collaborateur_id = c.id
from public.collaborateurs c
where c.pro_id = r.pro_id and c.titulaire and r.collaborateur_id is null;

-- ------------------------------------------------------------------
-- 3. Formule et personnes en service
-- ------------------------------------------------------------------
-- Nombre de personnes actives permis (titulaire compris), null : sans limite.
create or replace function public.equipe_limite(p_pro_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when public.formule_active(p_pro_id) = 'signature' then null else 3 end;
$$;

-- Personnes actives et dans la limite de la formule : le titulaire d'abord, puis l'ordre choisi.
create or replace function public.equipe_en_service(p_pro_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select x.id
  from (
    select c.id, row_number() over (order by c.titulaire desc, c.ordre, c.created_at, c.id) as rang
    from public.collaborateurs c
    where c.pro_id = p_pro_id and c.actif
  ) x
  where public.equipe_limite(p_pro_id) is null or x.rang <= public.equipe_limite(p_pro_id);
$$;

-- La personne fait-elle cette prestation ?
create or replace function public.equipe_fait_prestation(p_collaborateur_id uuid, p_prestation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select c.toutes_prestations
        or exists (select 1 from public.collaborateur_prestations cp where cp.collaborateur_id = c.id and cp.prestation_id = p_prestation_id)
    from public.collaborateurs c where c.id = p_collaborateur_id
  ), false);
$$;

-- ------------------------------------------------------------------
-- 4. Contrôles d'écriture
-- ------------------------------------------------------------------
create or replace function public.collaborateurs_controler()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.prenom := left(btrim(coalesce(new.prenom, '')), 60);
  new.nom := left(btrim(coalesce(new.nom, '')), 60);
  new.email := nullif(lower(btrim(coalesce(new.email, ''))), '');
  new.updated_at := now();

  if tg_op = 'UPDATE' then
    new.pro_id := old.pro_id;
    new.titulaire := old.titulaire;
    -- Une nouvelle adresse e-mail rend caduque l'invitation envoyée à l'ancienne.
    if new.email is distinct from old.email and new.user_id is null then
      new.invitation_cle := null;
      new.invitation_expire_le := null;
    end if;
  end if;
  if new.titulaire then
    new.actif := true;
  end if;

  return new;
end;
$$;

drop trigger if exists collaborateurs_controler on public.collaborateurs;
create trigger collaborateurs_controler
  before insert or update on public.collaborateurs
  for each row execute function public.collaborateurs_controler();

-- Limite de la formule, vérifiée quand une personne devient active.
-- Après l'écriture : les droits (RLS) ont déjà été vérifiés, rien ne fuit d'une autre équipe.
create or replace function public.collaborateurs_limite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limite integer := public.equipe_limite(new.pro_id);
begin
  if v_limite is not null
     and (select count(*) from public.collaborateurs c where c.pro_id = new.pro_id and c.actif) > v_limite then
    raise exception 'limite_equipe' using errcode = 'P0001', hint = 'Formule Essentiel : ' || v_limite || ' personnes au plus, titulaire compris.';
  end if;
  return null;
end;
$$;

drop trigger if exists collaborateurs_limite on public.collaborateurs;
create trigger collaborateurs_limite
  after insert on public.collaborateurs
  for each row
  when (new.actif and not new.titulaire)
  execute function public.collaborateurs_limite();

drop trigger if exists collaborateurs_limite_reactivation on public.collaborateurs;
create trigger collaborateurs_limite_reactivation
  after update of actif on public.collaborateurs
  for each row
  when (new.actif and not old.actif and not new.titulaire)
  execute function public.collaborateurs_limite();

create or replace function public.collaborateur_prestations_controler()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.collaborateurs c join public.prestations p on p.pro_id = c.pro_id
    where c.id = new.collaborateur_id and p.id = new.prestation_id
  ) then
    raise exception 'prestation_introuvable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists collaborateur_prestations_controler on public.collaborateur_prestations;
create trigger collaborateur_prestations_controler
  before insert or update on public.collaborateur_prestations
  for each row execute function public.collaborateur_prestations_controler();

-- Rendez-vous : sans personne précisée, c'est le titulaire ; sinon, une personne du même salon.
create or replace function public.rendez_vous_collaborateur()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.collaborateur_id is null then
    new.collaborateur_id := public.equipe_titulaire(new.pro_id);
  elsif not exists (select 1 from public.collaborateurs c where c.id = new.collaborateur_id and c.pro_id = new.pro_id) then
    raise exception 'collaborateur_introuvable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists rendez_vous_collaborateur on public.rendez_vous;
create trigger rendez_vous_collaborateur
  before insert or update of collaborateur_id, pro_id on public.rendez_vous
  for each row execute function public.rendez_vous_collaborateur();

create or replace function public.exceptions_planning_collaborateur()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.collaborateur_id is not null
     and not exists (select 1 from public.collaborateurs c where c.id = new.collaborateur_id and c.pro_id = new.pro_id) then
    raise exception 'collaborateur_introuvable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists exceptions_planning_collaborateur on public.exceptions_planning;
create trigger exceptions_planning_collaborateur
  before insert or update of collaborateur_id, pro_id on public.exceptions_planning
  for each row execute function public.exceptions_planning_collaborateur();

-- ------------------------------------------------------------------
-- 5. Droits : le titulaire gère son équipe ; le reste passe par les fonctions
-- ------------------------------------------------------------------
alter table public.collaborateurs enable row level security;
alter table public.collaborateur_prestations enable row level security;

drop policy if exists "Le pro gère son équipe" on public.collaborateurs;
create policy "Le pro gère son équipe" on public.collaborateurs
  for all to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()))
  with check (pro_id in (select id from public.pros where user_id = auth.uid()));

drop policy if exists "Le pro gère les prestations de son équipe" on public.collaborateur_prestations;
create policy "Le pro gère les prestations de son équipe" on public.collaborateur_prestations
  for all to authenticated
  using (collaborateur_id in (select c.id from public.collaborateurs c join public.pros p on p.id = c.pro_id where p.user_id = auth.uid()))
  with check (collaborateur_id in (select c.id from public.collaborateurs c join public.pros p on p.id = c.pro_id where p.user_id = auth.uid()));

revoke all on public.collaborateurs from anon, authenticated;
grant select on public.collaborateurs to authenticated;
grant insert (pro_id, prenom, nom, email, couleur, actif, reservable, toutes_prestations, horaires_semaine, ordre) on public.collaborateurs to authenticated;
grant update (prenom, nom, email, couleur, actif, reservable, toutes_prestations, horaires_semaine, ordre) on public.collaborateurs to authenticated;
-- Suppression : retirer_collaborateur() (rendez-vous à venir rendus au titulaire).

revoke all on public.collaborateur_prestations from anon, authenticated;
grant select, insert, delete on public.collaborateur_prestations to authenticated;

-- ------------------------------------------------------------------
-- 6. Horaires d'une personne
-- ------------------------------------------------------------------
-- Plages d'un jour lues dans une semaine au format de pros.horaires_semaine.
create or replace function public.plages_semaine(p_semaine jsonb, p_jour date)
returns int4multirange
language sql
immutable
as $$
  select coalesce(range_agg(int4range(d, f)), '{}'::int4multirange)
  from (
    select public.minutes_du_jour((pl ->> 'debut')::time) as d,
           case when pl ->> 'fin' = '24:00' then 1440 else public.minutes_du_jour((pl ->> 'fin')::time) end as f
    from jsonb_array_elements(
      case when coalesce((p_semaine -> (extract(dow from p_jour)::int)::text ->> 'ouvert')::boolean, false)
           then coalesce(p_semaine -> (extract(dow from p_jour)::int)::text -> 'plages', '[]'::jsonb)
           else '[]'::jsonb end
    ) pl
  ) x
  where f > d;
$$;

-- Salon : horaires habituels et exceptions du salon (collaborateur_id null).
create or replace function public.plages_du_jour(p_pro_id uuid, p_jour date)
returns int4multirange
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_plages int4multirange;
  v_exception record;
begin
  select coalesce(range_agg(int4range(public.minutes_du_jour(h.debut), public.minutes_du_jour(h.fin))), '{}'::int4multirange)
    into v_plages
  from public.plages_habituelles(p_pro_id, p_jour) h
  where h.fin > h.debut;

  select * into v_exception
  from public.exceptions_planning e
  where e.pro_id = p_pro_id and e.collaborateur_id is null and e.type = 'ouverture'
    and p_jour between e.date_debut and e.date_fin and e.heure_debut is not null
  order by e.date_debut desc, e.created_at desc
  limit 1;
  if found then
    v_plages := int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
  end if;

  if exists (
    select 1 from public.exceptions_planning e
    where e.pro_id = p_pro_id and e.collaborateur_id is null and e.type = 'conges' and p_jour between e.date_debut and e.date_fin
  ) then
    return '{}'::int4multirange;
  end if;

  for v_exception in
    select * from public.exceptions_planning e
    where e.pro_id = p_pro_id and e.collaborateur_id is null and e.type = 'fermeture' and p_jour between e.date_debut and e.date_fin
  loop
    if v_exception.heure_debut is null then
      return '{}'::int4multirange;
    end if;
    v_plages := v_plages - int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
  end loop;

  return v_plages;
end;
$$;

/*
 * Plages d'une personne pour un jour.
 *   1. Ses horaires, ou ceux du salon (avec une ouverture exceptionnelle du salon) s'il les suit.
 *   2. Son ouverture exceptionnelle remplace la journée.
 *   3. Congés du salon ou les siens : journée fermée.
 *   4. Fermetures du salon et les siennes : retirées.
 */
create or replace function public.plages_collaborateur(p_collaborateur_id uuid, p_jour date)
returns int4multirange
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.collaborateurs%rowtype;
  v_plages int4multirange;
  v_exception record;
begin
  select * into c from public.collaborateurs where id = p_collaborateur_id;
  if not found then
    return '{}'::int4multirange;
  end if;

  if c.horaires_semaine is null then
    select coalesce(range_agg(int4range(public.minutes_du_jour(h.debut), public.minutes_du_jour(h.fin))), '{}'::int4multirange)
      into v_plages
    from public.plages_habituelles(c.pro_id, p_jour) h
    where h.fin > h.debut;

    select * into v_exception
    from public.exceptions_planning e
    where e.pro_id = c.pro_id and e.collaborateur_id is null and e.type = 'ouverture'
      and p_jour between e.date_debut and e.date_fin and e.heure_debut is not null
    order by e.date_debut desc, e.created_at desc
    limit 1;
    if found then
      v_plages := int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
    end if;
  else
    v_plages := public.plages_semaine(c.horaires_semaine, p_jour);
  end if;

  select * into v_exception
  from public.exceptions_planning e
  where e.collaborateur_id = c.id and e.type = 'ouverture'
    and p_jour between e.date_debut and e.date_fin and e.heure_debut is not null
  order by e.date_debut desc, e.created_at desc
  limit 1;
  if found then
    v_plages := int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
  end if;

  if exists (
    select 1 from public.exceptions_planning e
    where e.pro_id = c.pro_id and (e.collaborateur_id is null or e.collaborateur_id = c.id)
      and e.type = 'conges' and p_jour between e.date_debut and e.date_fin
  ) then
    return '{}'::int4multirange;
  end if;

  for v_exception in
    select * from public.exceptions_planning e
    where e.pro_id = c.pro_id and (e.collaborateur_id is null or e.collaborateur_id = c.id)
      and e.type = 'fermeture' and p_jour between e.date_debut and e.date_fin
  loop
    if v_exception.heure_debut is null then
      return '{}'::int4multirange;
    end if;
    v_plages := v_plages - int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
  end loop;

  return v_plages;
end;
$$;

-- ------------------------------------------------------------------
-- 7. Réservation en ligne : une personne choisie, ou la première libre
-- ------------------------------------------------------------------
drop function if exists public.widget_reserver(text, text, uuid, timestamptz, text, text, text, text, text, jsonb);
drop function if exists public.reserver_en_ligne(text, uuid, timestamptz, text, text, text, text, text, jsonb);

create or replace function public.reserver_en_ligne(
  p_slug text,
  p_prestation_id uuid,
  p_debut timestamptz,
  p_prenom text,
  p_nom text,
  p_email text,
  p_telephone text,
  p_note text default '',
  p_options jsonb default '[]'::jsonb,
  p_collaborateur_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_fuseau constant text := 'Europe/Paris';
  v_page public.pages_publiques%rowtype;
  v_prestation jsonb;
  v_prenom text := btrim(coalesce(p_prenom, ''));
  v_nom text := btrim(coalesce(p_nom, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_telephone text := btrim(coalesce(p_telephone, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  v_duree integer;
  v_pause integer;
  v_battement integer;
  v_pas integer;
  v_prix integer;
  v_remise integer := 0;
  v_supplement integer := 0;
  v_choix jsonb;
  v_option jsonb;
  v_id_option text;
  v_quantite integer;
  v_prix_option integer;
  v_duree_option integer;
  v_options jsonb := '[]'::jsonb;
  v_vus text[] := '{}';
  v_local timestamp;
  v_jour date;
  v_minute integer;
  v_promo record;
  v_cliente uuid;
  v_id uuid;
  v_fin timestamptz;
  v_candidats uuid[];
  v_candidat uuid;
  v_choisi uuid;
  v_dans_horaires boolean := false;
  v_titulaire uuid;
begin
  -- Coordonnées
  if char_length(v_prenom) not between 1 and 60
     or char_length(v_nom) not between 1 and 60
     or char_length(v_email) > 254
     or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or char_length(v_telephone) > 30
     or char_length(regexp_replace(v_telephone, '\D', '', 'g')) < 10 then
    raise exception 'coordonnees_invalides' using errcode = 'P0001';
  end if;

  -- Professionnel et prestation proposée en ligne
  select * into v_page from public.pages_publiques where lower(slug) = lower(btrim(coalesce(p_slug, ''))) limit 1;
  if not found then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  select to_jsonb(p) into v_prestation
  from public.prestations p
  where p.id = p_prestation_id and p.pro_id = v_page.pro_id;
  if v_prestation is null
     or not coalesce((v_prestation ->> 'visible')::boolean, true)
     or coalesce((v_prestation ->> 'archivee')::boolean, false) then
    raise exception 'prestation_introuvable' using errcode = 'P0001';
  end if;

  v_duree := coalesce((v_prestation ->> 'duree_minutes')::integer, (v_prestation ->> 'duree_min')::integer, 60);
  v_pause := greatest(coalesce((v_prestation ->> 'pause_minutes')::integer, 0), 0);
  v_prix := coalesce((v_prestation ->> 'prix_centimes')::integer, round((v_prestation ->> 'prix')::numeric * 100)::integer, 0);
  v_battement := greatest(coalesce(v_page.battement_minutes, 0), 0);
  v_pas := greatest(coalesce(v_page.pas_creneaux_minutes, 30), 5);

  -- Options : seulement celles proposées pour cette prestation, chacune une fois
  if p_options is null or jsonb_typeof(p_options) <> 'array' or jsonb_array_length(p_options) > 10 then
    raise exception 'option_inconnue' using errcode = 'P0001';
  end if;
  for v_choix in select * from jsonb_array_elements(p_options) loop
    v_id_option := v_choix ->> 'id';
    if v_id_option is null or v_id_option = any (v_vus) then
      raise exception 'option_inconnue' using errcode = 'P0001';
    end if;
    v_vus := v_vus || v_id_option;

    select e into v_option
    from jsonb_array_elements(coalesce(v_prestation -> 'options', '[]'::jsonb)) e
    where jsonb_typeof(e) = 'object' and e ->> 'id' = v_id_option and coalesce(e ->> 'nom', '') <> ''
    limit 1;
    if v_option is null
       and to_regclass('public.options_prestations') is not null
       and exists (
         select 1 from jsonb_array_elements(coalesce(v_prestation -> 'options', '[]'::jsonb)) e
         where (jsonb_typeof(e) = 'string' and e #>> '{}' = v_id_option) or (jsonb_typeof(e) = 'object' and e ->> 'id' = v_id_option)
       ) then
      execute 'select to_jsonb(o) from public.options_prestations o where o.id::text = $1 and o.pro_id = $2'
        into v_option using v_id_option, v_page.pro_id;
    end if;
    if v_option is null then
      raise exception 'option_inconnue' using errcode = 'P0001';
    end if;

    if coalesce(v_option ->> 'unite', 'forfait') = 'ongle' then
      v_quantite := coalesce((v_choix ->> 'quantite')::integer, 1);
      if v_quantite not between 1 and 10 then
        raise exception 'option_inconnue' using errcode = 'P0001';
      end if;
    else
      v_quantite := 1;
    end if;
    v_prix_option := greatest(coalesce((v_option ->> 'prixCentimes')::integer, (v_option ->> 'prix_centimes')::integer, 0), 0) * v_quantite;
    v_duree_option := greatest(coalesce((v_option ->> 'dureeMinutes')::integer, (v_option ->> 'duree_minutes')::integer, 0), 0) * v_quantite;
    v_supplement := v_supplement + v_prix_option;
    v_duree := v_duree + v_duree_option;
    v_options := v_options || jsonb_build_object(
      'id', v_id_option, 'nom', v_option ->> 'nom', 'quantite', v_quantite,
      'unite', coalesce(v_option ->> 'unite', 'forfait'), 'prix_centimes', v_prix_option, 'duree_minutes', v_duree_option
    );
  end loop;

  -- Moment : grille, délai, horizon
  v_local := p_debut at time zone c_fuseau;
  v_jour := v_local::date;
  v_minute := (extract(hour from v_local) * 60 + extract(minute from v_local))::integer;
  if extract(second from v_local) <> 0 or v_minute % v_pas <> 0 then
    raise exception 'creneau_indisponible' using errcode = 'P0001';
  end if;
  if p_debut < now() + make_interval(hours => greatest(coalesce(v_page.delai_min_heures, 0), 0)) then
    raise exception 'delai_depasse' using errcode = 'P0001';
  end if;
  if v_jour > (now() at time zone c_fuseau)::date + greatest(coalesce(v_page.horizon_jours, 60), 0) then
    raise exception 'trop_loin' using errcode = 'P0001';
  end if;

  v_fin := p_debut + make_interval(mins => v_duree);

  -- Personnes possibles : en service, réservables, qui font cette prestation (dans l'ordre de l'équipe).
  select coalesce(array_agg(c.id order by c.titulaire desc, c.ordre, c.created_at, c.id), '{}')
    into v_candidats
  from public.collaborateurs c
  where c.pro_id = v_page.pro_id
    and c.reservable
    and c.id in (select public.equipe_en_service(v_page.pro_id))
    and public.equipe_fait_prestation(c.id, p_prestation_id);

  if p_collaborateur_id is not null then
    if not (p_collaborateur_id = any (v_candidats)) then
      raise exception 'collaborateur_introuvable' using errcode = 'P0001';
    end if;
    v_candidats := array[p_collaborateur_id];
  elsif cardinality(v_candidats) = 0 then
    raise exception 'hors_horaires' using errcode = 'P0001';
  end if;

  -- Un seul client à la fois par professionnel, jusqu'à la fin de la transaction.
  perform pg_advisory_xact_lock(hashtextextended('reservation:' || v_page.pro_id::text, 0));

  v_titulaire := public.equipe_titulaire(v_page.pro_id);
  foreach v_candidat in array v_candidats loop
    continue when not (int4range(v_minute, v_minute + v_duree) <@ public.plages_collaborateur(v_candidat, v_jour));
    v_dans_horaires := true;
    continue when exists (
      select 1 from public.rendez_vous r
      where r.pro_id = v_page.pro_id
        and coalesce(r.collaborateur_id, v_titulaire) = v_candidat
        and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'
        and r.debut < v_fin + make_interval(mins => v_pause + v_battement)
        and r.fin + make_interval(mins => v_battement) > p_debut
    );
    v_choisi := v_candidat;
    exit;
  end loop;

  if v_choisi is null then
    if v_dans_horaires then
      raise exception 'creneau_indisponible' using errcode = 'P0001';
    end if;
    raise exception 'hors_horaires' using errcode = 'P0001';
  end if;

  -- Garde-fou contre les réservations en série : 5 rendez-vous à venir au plus par adresse e-mail.
  if (
    select count(*) from public.rendez_vous r
    where r.pro_id = v_page.pro_id and lower(coalesce(r.cliente_email, '')) = v_email and r.debut > now()
      and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'
  ) >= 5 then
    raise exception 'limite_atteinte' using errcode = 'P0001';
  end if;

  -- Prix : la promotion s'applique à la prestation, pas aux options.
  select * into v_promo from public.promotion_en_cours(p_prestation_id, now());
  if found then
    v_remise := v_promo.prix_initial - v_promo.prix_promo;
  end if;

  -- Fiche client retrouvée (e-mail ou téléphone) ou créée.
  if to_regprocedure('public.fidelite_cliente_du_rdv(uuid,jsonb)') is not null then
    execute 'select public.fidelite_cliente_du_rdv($1, $2)' into v_cliente
      using v_page.pro_id, jsonb_build_object('cliente_nom', v_prenom || ' ' || v_nom, 'cliente_email', v_email, 'cliente_telephone', v_telephone);
  end if;

  -- Le prix vient d'ici : le déclencheur des promotions ne le recalcule pas.
  perform set_config('prestia.reservation', 'oui', true);
  insert into public.rendez_vous (
    pro_id, collaborateur_id, prestation_id, prestation_nom, debut, fin, cliente_id, cliente_nom, cliente_email, cliente_telephone,
    note, en_ligne, prix_centimes, prix_initial_centimes, promotion_id, promotion_motif, options_choisies
  ) values (
    v_page.pro_id, v_choisi, p_prestation_id, v_prestation ->> 'nom', p_debut, v_fin, v_cliente, v_prenom || ' ' || v_nom, v_email, v_telephone,
    nullif(v_note, ''), true, v_prix - v_remise + v_supplement,
    case when v_remise > 0 then v_prix + v_supplement end,
    case when v_remise > 0 then v_promo.promotion_id end,
    case when v_remise > 0 then v_promo.motif end,
    v_options
  )
  returning id into v_id;
  perform set_config('prestia.reservation', '', true);

  return jsonb_build_object(
    'id', v_id,
    'debut', p_debut,
    'fin', v_fin,
    'prestation', v_prestation ->> 'nom',
    'options', v_options,
    'prix_centimes', v_prix - v_remise + v_supplement,
    'prix_initial_centimes', case when v_remise > 0 then v_prix + v_supplement end,
    'promotion_motif', case when v_remise > 0 then v_promo.motif end,
    'collaborateur', (select jsonb_build_object('id', c.id, 'prenom', c.prenom) from public.collaborateurs c where c.id = v_choisi)
  );
end;
$$;

create or replace function public.widget_reserver(
  p_cle text,
  p_site text,
  p_prestation_id uuid,
  p_debut timestamptz,
  p_prenom text,
  p_nom text,
  p_email text,
  p_telephone text,
  p_note text default '',
  p_options jsonb default '[]'::jsonb,
  p_collaborateur_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_slug text;
  v_actif boolean;
  v_resultat jsonb;
begin
  select pp.slug, w.actif into v_slug, v_actif
  from public.widgets_reservation w
  join public.pages_publiques pp on pp.pro_id = w.pro_id
  where w.cle = lower(btrim(coalesce(p_cle, '')))
  limit 1;
  if v_slug is null then
    raise exception 'pro_introuvable' using errcode = 'P0001';
  end if;
  if not v_actif then
    raise exception 'widget_inactif' using errcode = 'P0001';
  end if;

  perform set_config('prestia.origine', 'widget', true);
  perform set_config('prestia.origine_site', coalesce(public.widget_hote(p_site), ''), true);
  v_resultat := public.reserver_en_ligne(v_slug, p_prestation_id, p_debut, p_prenom, p_nom, p_email, p_telephone, p_note, p_options, p_collaborateur_id);
  perform set_config('prestia.origine', '', true);
  perform set_config('prestia.origine_site', '', true);
  return v_resultat;
end;
$$;

-- ------------------------------------------------------------------
-- 8. Page publique : l'équipe réservable, les exceptions et les créneaux pris par personne
-- ------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.page_publique_salon(text)') is null then
    alter function public.page_publique(text) rename to page_publique_salon;
  end if;
end;
$$;
revoke all on function public.page_publique_salon(text) from public, anon, authenticated;

create or replace function public.page_publique(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_resultat jsonb := public.page_publique_salon(p_slug);
  v_pro_id uuid;
  v_titulaire uuid;
  v_horizon integer;
begin
  if v_resultat is null then
    return null;
  end if;
  v_pro_id := (v_resultat #>> '{page,pro_id}')::uuid;
  v_titulaire := public.equipe_titulaire(v_pro_id);
  v_horizon := coalesce((v_resultat #>> '{page,horizon_jours}')::int, 60);

  -- Personnes réservables (prénom seulement), avec leurs prestations et leurs horaires.
  v_resultat := v_resultat || jsonb_build_object('equipe', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'prenom', c.prenom,
      'couleur', c.couleur,
      'titulaire', c.titulaire,
      'toutes_prestations', c.toutes_prestations,
      'prestations', coalesce((select jsonb_agg(cp.prestation_id) from public.collaborateur_prestations cp where cp.collaborateur_id = c.id), '[]'::jsonb),
      'horaires_semaine', c.horaires_semaine
    ) order by c.titulaire desc, c.ordre, c.created_at, c.id)
    from public.collaborateurs c
    where c.pro_id = v_pro_id and c.reservable and c.id in (select public.equipe_en_service(v_pro_id))
  ), '[]'::jsonb));

  v_resultat := v_resultat || jsonb_build_object('exceptions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'type', e.type,
      'date_debut', e.date_debut, 'date_fin', e.date_fin,
      'heure_debut', e.heure_debut, 'heure_fin', e.heure_fin,
      'collaborateur_id', e.collaborateur_id
    ) order by e.date_debut, e.created_at)
    from public.exceptions_planning e
    where e.pro_id = v_pro_id and e.date_fin >= current_date
  ), '[]'::jsonb));

  if v_resultat -> 'occupes' is not null and jsonb_typeof(v_resultat -> 'occupes') = 'array' then
    begin
      v_resultat := v_resultat || jsonb_build_object('occupes', coalesce((
        select jsonb_agg(jsonb_build_object('debut', r.debut, 'fin', r.fin, 'collaborateur_id', coalesce(r.collaborateur_id, v_titulaire)))
        from public.rendez_vous r
        where r.pro_id = v_pro_id
          and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'
          and r.fin > now()
          and r.debut < now() + make_interval(days => v_horizon + 1)
      ), '[]'::jsonb));
    exception when others then
      null;
    end;
  end if;

  return v_resultat;
end;
$$;

-- ------------------------------------------------------------------
-- 9. Côté titulaire : invitation, retrait, attribution d'un rendez-vous
-- ------------------------------------------------------------------
create or replace function public.equipe_mon_pro()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.pros where user_id = auth.uid() limit 1;
$$;

-- Crée (ou renouvelle) le lien d'invitation, valable 14 jours ; l'envoie par e-mail si demandé.
create or replace function public.inviter_collaborateur(p_collaborateur_id uuid, p_envoyer boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  c public.collaborateurs%rowtype;
  v_cle text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expire timestamptz := now() + interval '14 days';
begin
  select * into c from public.collaborateurs where id = p_collaborateur_id and pro_id = public.equipe_mon_pro();
  if not found or c.titulaire then
    raise exception 'collaborateur_introuvable' using errcode = 'P0001';
  end if;
  if c.user_id is not null then
    raise exception 'deja_rejoint' using errcode = 'P0001';
  end if;
  if c.email is null then
    raise exception 'email_requis' using errcode = 'P0001';
  end if;
  if not c.actif or c.id not in (select public.equipe_en_service(c.pro_id)) then
    raise exception 'limite_equipe' using errcode = 'P0001';
  end if;

  update public.collaborateurs set invitation_cle = v_cle, invitation_expire_le = v_expire where id = c.id;

  if p_envoyer then
    insert into public.emails (type, destinataire, pro_id, donnees, cle_unique)
    values (
      'equipe_invitation', c.email, c.pro_id,
      jsonb_build_object(
        'atelier', public.email_atelier_json(c.pro_id),
        'invitation', jsonb_build_object('prenom', c.prenom, 'cle', v_cle, 'expire_le', v_expire,
          'invitant', (select pr.full_name from public.profiles pr where pr.id = auth.uid()))
      ),
      'equipe_invitation:' || v_cle
    );
  end if;

  return jsonb_build_object('cle', v_cle, 'expire_le', v_expire);
end;
$$;

-- Retire une personne de l'équipe : ses rendez-vous à venir reviennent au titulaire.
create or replace function public.retirer_collaborateur(p_collaborateur_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  c public.collaborateurs%rowtype;
  v_rendus integer;
begin
  select * into c from public.collaborateurs where id = p_collaborateur_id and pro_id = public.equipe_mon_pro();
  if not found or c.titulaire then
    raise exception 'collaborateur_introuvable' using errcode = 'P0001';
  end if;
  update public.rendez_vous set collaborateur_id = public.equipe_titulaire(c.pro_id)
  where collaborateur_id = c.id and fin > now();
  get diagnostics v_rendus = row_count;
  delete from public.collaborateurs where id = c.id;
  return v_rendus;
end;
$$;

-- Confie un rendez-vous à une autre personne (refusé si elle est déjà prise, sauf p_forcer).
create or replace function public.rdv_attribuer(p_rendez_vous_id uuid, p_collaborateur_id uuid, p_forcer boolean default false)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r public.rendez_vous%rowtype;
  v_titulaire uuid;
begin
  select * into r from public.rendez_vous where id = p_rendez_vous_id and pro_id = public.equipe_mon_pro();
  if not found then
    raise exception 'rendez_vous_introuvable' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.collaborateurs c where c.id = p_collaborateur_id and c.pro_id = r.pro_id) then
    raise exception 'collaborateur_introuvable' using errcode = 'P0001';
  end if;
  v_titulaire := public.equipe_titulaire(r.pro_id);
  if not p_forcer and exists (
    select 1 from public.rendez_vous x
    where x.pro_id = r.pro_id and x.id <> r.id
      and coalesce(x.collaborateur_id, v_titulaire) = p_collaborateur_id
      and coalesce(to_jsonb(x) ->> 'statut', '') <> 'annule'
      and x.debut < r.fin and x.fin > r.debut
  ) then
    raise exception 'creneau_indisponible' using errcode = 'P0001';
  end if;
  update public.rendez_vous set collaborateur_id = p_collaborateur_id where id = r.id;
end;
$$;

-- ------------------------------------------------------------------
-- 10. Côté collaborateur : rejoindre, son agenda, ses clients
-- ------------------------------------------------------------------
-- Masque une adresse : c***@exemple.fr
create or replace function public.equipe_masquer_email(p_email text)
returns text
language sql
immutable
as $$
  select case when p_email is null then null
              else left(p_email, 1) || '***@' || split_part(p_email, '@', 2) end;
$$;

-- Ce qu'un visiteur voit d'une invitation avant de se connecter.
create or replace function public.invitation_equipe(p_cle text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'atelier', coalesce(pp.nom_atelier, p.nom, ''),
    'prenom', c.prenom,
    'email', public.equipe_masquer_email(c.email),
    'expire_le', c.invitation_expire_le
  )
  from public.collaborateurs c
  join public.pros p on p.id = c.pro_id
  left join public.pages_publiques pp on pp.pro_id = c.pro_id
  where c.invitation_cle = lower(btrim(coalesce(p_cle, ''))) and c.invitation_expire_le > now() and c.user_id is null
  limit 1;
$$;

create or replace function public.rejoindre_equipe(p_cle text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  c public.collaborateurs%rowtype;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'connexion_requise' using errcode = 'P0001';
  end if;
  select * into c from public.collaborateurs
  where invitation_cle = lower(btrim(coalesce(p_cle, ''))) and invitation_expire_le > now() and user_id is null
  for update;
  if not found then
    raise exception 'invitation_invalide' using errcode = 'P0001';
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_email is distinct from c.email then
    raise exception 'email_different' using errcode = 'P0001', hint = public.equipe_masquer_email(c.email);
  end if;
  if exists (select 1 from public.pros p where p.id = c.pro_id and p.user_id = auth.uid()) then
    raise exception 'deja_titulaire' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.collaborateurs x where x.user_id = auth.uid()) then
    raise exception 'deja_equipe' using errcode = 'P0001';
  end if;

  update public.collaborateurs
  set user_id = auth.uid(), invitation_cle = null, invitation_expire_le = null, rejoint_le = now()
  where id = c.id;

  return jsonb_build_object('collaborateur_id', c.id, 'prenom', c.prenom);
end;
$$;

-- Fiche de la personne connectée dans son équipe (null : elle n'est collaboratrice nulle part).
create or replace function public.mon_equipe()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', c.id,
    'prenom', c.prenom,
    'nom', c.nom,
    'couleur', c.couleur,
    'en_service', c.id in (select public.equipe_en_service(c.pro_id)),
    'horaires_semaine', c.horaires_semaine,
    'atelier', jsonb_build_object('nom', coalesce(pp.nom_atelier, p.nom, ''), 'slug', coalesce(pp.slug, p.slug))
  )
  from public.collaborateurs c
  join public.pros p on p.id = c.pro_id
  left join public.pages_publiques pp on pp.pro_id = c.pro_id
  where c.user_id = auth.uid()
  limit 1;
$$;

-- Identifiant de la personne connectée, si elle est en service.
create or replace function public.equipe_moi()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.collaborateurs%rowtype;
begin
  select * into c from public.collaborateurs where user_id = auth.uid() limit 1;
  if not found then
    raise exception 'acces_refuse' using errcode = 'P0001';
  end if;
  if not c.actif or c.id not in (select public.equipe_en_service(c.pro_id)) then
    raise exception 'acces_suspendu' using errcode = 'P0001';
  end if;
  return c.id;
end;
$$;

-- Ses rendez-vous sur une période (62 jours au plus).
create or replace function public.mon_agenda_equipe(p_debut timestamptz, p_fin timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_moi uuid := public.equipe_moi();
begin
  if p_fin <= p_debut or p_fin - p_debut > interval '62 days' then
    raise exception 'periode_invalide' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id,
      'debut', r.debut,
      'fin', r.fin,
      'prestation_nom', r.prestation_nom,
      'cliente_id', r.cliente_id,
      'cliente_nom', r.cliente_nom,
      'cliente_telephone', r.cliente_telephone,
      'note', r.note,
      'options_choisies', r.options_choisies,
      'prix_centimes', r.prix_centimes,
      'statut', to_jsonb(r) ->> 'statut'
    ) order by r.debut)
    from public.rendez_vous r
    where r.collaborateur_id = v_moi and r.debut < p_fin and r.fin > p_debut
  ), '[]'::jsonb);
end;
$$;

-- Clients qu'il a reçus ou qu'il va recevoir.
create or replace function public.mes_clients_equipe()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_moi uuid := public.equipe_moi();
begin
  return coalesce((
    select jsonb_agg(x order by x ->> 'nom_complet')
    from (
      select jsonb_build_object(
        'id', cl.id,
        'prenom', cl.prenom,
        'nom', cl.nom,
        'nom_complet', btrim(coalesce(cl.prenom, '') || ' ' || coalesce(cl.nom, '')),
        'telephone', cl.telephone,
        'nb_rendez_vous', count(r.id) filter (where coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'),
        'dernier', max(r.debut) filter (where r.debut <= now() and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'),
        'prochain', min(r.debut) filter (where r.debut > now() and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule')
      ) as x
      from public.clientes cl
      join public.rendez_vous r on r.cliente_id = cl.id and r.collaborateur_id = v_moi
      group by cl.id
    ) t
  ), '[]'::jsonb);
end;
$$;

-- Fiche d'un de ses clients : coordonnées, fiche technique, rendez-vous avec lui (sans les notes privées du salon).
create or replace function public.fiche_client_equipe(p_cliente_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_moi uuid := public.equipe_moi();
  v_fiche jsonb;
begin
  if not exists (select 1 from public.rendez_vous r where r.cliente_id = p_cliente_id and r.collaborateur_id = v_moi) then
    raise exception 'acces_refuse' using errcode = 'P0001';
  end if;
  select jsonb_build_object(
    'id', cl.id, 'prenom', cl.prenom, 'nom', cl.nom, 'email', cl.email, 'telephone', cl.telephone,
    'instagram', to_jsonb(cl) ->> 'instagram',
    'fiche_technique', to_jsonb(cl) -> 'fiche_technique'
  ) into v_fiche
  from public.clientes cl where cl.id = p_cliente_id;

  return v_fiche || jsonb_build_object('rendez_vous', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'debut', r.debut, 'fin', r.fin, 'prestation_nom', r.prestation_nom, 'note', r.note,
      'statut', to_jsonb(r) ->> 'statut'
    ) order by r.debut desc)
    from public.rendez_vous r where r.cliente_id = p_cliente_id and r.collaborateur_id = v_moi
  ), '[]'::jsonb));
end;
$$;

-- ------------------------------------------------------------------
-- 11. E-mail d'invitation (toujours envoyé : c'est une demande explicite du titulaire)
-- ------------------------------------------------------------------
alter table public.emails drop constraint if exists emails_type;
alter table public.emails add constraint emails_type check (type in (
  'client_confirmation', 'client_rappel', 'client_changement', 'client_message',
  'pro_reservation', 'pro_annulation', 'pro_message', 'pro_demain',
  'support_accuse', 'support_equipe', 'support_reponse',
  'equipe_invitation'
));

create or replace function public.email_autorise(p_email text, p_type text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_type in ('support_accuse', 'support_equipe', 'support_reponse', 'equipe_invitation') then true
    else coalesce(
      (select case
                when ep.choix ->> 'tous' = 'false' and p_type <> 'client_saisie' then false
                else coalesce((ep.choix ->> p_type)::boolean, public.email_choix_defaut(p_type))
              end
       from public.emails_preferences ep where ep.email = lower(btrim(p_email))),
      public.email_choix_defaut(p_type)
    )
  end;
$$;

-- ------------------------------------------------------------------
-- 12. Droits d'exécution
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  -- Internes : appelées par les autres fonctions ou les déclencheurs.
  foreach f in array array[
    'public.equipe_prenom_titulaire(uuid)',
    'public.equipe_creer_titulaire()',
    'public.equipe_titulaire(uuid)',
    'public.equipe_limite(uuid)',
    'public.equipe_en_service(uuid)',
    'public.equipe_fait_prestation(uuid, uuid)',
    'public.collaborateurs_controler()',
    'public.collaborateurs_limite()',
    'public.collaborateur_prestations_controler()',
    'public.rendez_vous_collaborateur()',
    'public.exceptions_planning_collaborateur()',
    'public.plages_du_jour(uuid, date)',
    'public.plages_collaborateur(uuid, date)',
    'public.equipe_mon_pro()',
    'public.equipe_moi()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;

  -- Visiteurs et comptes.
  foreach f in array array[
    'public.reserver_en_ligne(text, uuid, timestamptz, text, text, text, text, text, jsonb, uuid)',
    'public.widget_reserver(text, text, uuid, timestamptz, text, text, text, text, text, jsonb, uuid)',
    'public.page_publique(text)',
    'public.invitation_equipe(text)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;

  -- Comptes connectés.
  foreach f in array array[
    'public.inviter_collaborateur(uuid, boolean)',
    'public.retirer_collaborateur(uuid)',
    'public.rdv_attribuer(uuid, uuid, boolean)',
    'public.rejoindre_equipe(text)',
    'public.mon_equipe()',
    'public.mon_agenda_equipe(timestamptz, timestamptz)',
    'public.mes_clients_equipe()',
    'public.fiche_client_equipe(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
