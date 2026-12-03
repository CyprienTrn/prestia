-- Réservation en ligne, vérifiée par la base.
--
-- La page publique et la page de réservation calculent les créneaux avec le même moteur (navigateur).
-- Au moment de confirmer, reserver_en_ligne revérifie tout, avec les mêmes règles :
--   horaires du jour (habituels, ouverture exceptionnelle, congés, fermetures), délai minimum,
--   horizon de réservation, grille des créneaux, rendez-vous déjà pris (avec le temps entre deux
--   rendez-vous et la pause de la prestation). Un verrou par professionnel empêche deux clients de
--   prendre le même créneau au même instant.
-- Le prix est calculé ici : prestation (moins la promotion en cours) + options choisies.
-- Le rendez-vous est rattaché à la fiche client (retrouvée ou créée), comme pour la fidélité.
--
-- Heures locales : Europe/Paris.
-- À appliquer après 20261128090000_promotions.sql. Rejouable sans erreur.

-- ------------------------------------------------------------------
-- 1. Options choisies, gardées sur le rendez-vous
-- ------------------------------------------------------------------
alter table public.rendez_vous add column if not exists options_choisies jsonb not null default '[]'::jsonb;

-- ------------------------------------------------------------------
-- 2. Plages ouvertes d'un jour, en minutes depuis minuit
--    Même ordre que l'application : habituelles → ouverture exceptionnelle (remplace)
--    → congés (ferment tout) → fermetures (retirent des heures, ou tout le jour).
-- ------------------------------------------------------------------
create or replace function public.minutes_du_jour(p_heure time)
returns integer
language sql
immutable
as $$
  select case when p_heure >= time '23:59:00' then 1440 else (extract(hour from p_heure) * 60 + extract(minute from p_heure))::integer end;
$$;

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
  where e.pro_id = p_pro_id and e.type = 'ouverture' and p_jour between e.date_debut and e.date_fin and e.heure_debut is not null
  order by e.date_debut desc, e.created_at desc
  limit 1;
  if found then
    v_plages := int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
  end if;

  if exists (
    select 1 from public.exceptions_planning e
    where e.pro_id = p_pro_id and e.type = 'conges' and p_jour between e.date_debut and e.date_fin
  ) then
    return '{}'::int4multirange;
  end if;

  for v_exception in
    select * from public.exceptions_planning e
    where e.pro_id = p_pro_id and e.type = 'fermeture' and p_jour between e.date_debut and e.date_fin
  loop
    if v_exception.heure_debut is null then
      return '{}'::int4multirange;
    end if;
    v_plages := v_plages - int4multirange(int4range(public.minutes_du_jour(v_exception.heure_debut), public.minutes_du_jour(v_exception.heure_fin)));
  end loop;

  return v_plages;
end;
$$;

revoke all on function public.plages_du_jour(uuid, date) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- 3. Réservation
-- ------------------------------------------------------------------
-- p_options : [{ "id": "…", "quantite": 2 }] (quantité seulement pour les options « par ongle »).
-- Erreurs (message) : coordonnees_invalides, pro_introuvable, prestation_introuvable, option_inconnue,
--   creneau_indisponible, hors_horaires, delai_depasse, trop_loin, limite_atteinte.
create or replace function public.reserver_en_ligne(
  p_slug text,
  p_prestation_id uuid,
  p_debut timestamptz,
  p_prenom text,
  p_nom text,
  p_email text,
  p_telephone text,
  p_note text default '',
  p_options jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
volatile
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

    -- Option décrite dans la prestation…
    select e into v_option
    from jsonb_array_elements(coalesce(v_prestation -> 'options', '[]'::jsonb)) e
    where jsonb_typeof(e) = 'object' and e ->> 'id' = v_id_option and coalesce(e ->> 'nom', '') <> ''
    limit 1;
    -- … ou simplement référencée, et décrite dans le catalogue d'options du professionnel.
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

  -- Moment : grille, délai, horizon, horaires du jour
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
  if not (int4range(v_minute, v_minute + v_duree) <@ public.plages_du_jour(v_page.pro_id, v_jour)) then
    raise exception 'hors_horaires' using errcode = 'P0001';
  end if;

  v_fin := p_debut + make_interval(mins => v_duree);

  -- Un seul client à la fois par professionnel, jusqu'à la fin de la transaction.
  perform pg_advisory_xact_lock(hashtextextended('reservation:' || v_page.pro_id::text, 0));

  if exists (
    select 1 from public.rendez_vous r
    where r.pro_id = v_page.pro_id
      and coalesce(to_jsonb(r) ->> 'statut', '') <> 'annule'
      and r.debut < v_fin + make_interval(mins => v_pause + v_battement)
      and r.fin + make_interval(mins => v_battement) > p_debut
  ) then
    raise exception 'creneau_indisponible' using errcode = 'P0001';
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
    pro_id, prestation_id, prestation_nom, debut, fin, cliente_id, cliente_nom, cliente_email, cliente_telephone,
    note, en_ligne, prix_centimes, prix_initial_centimes, promotion_id, promotion_motif, options_choisies
  ) values (
    v_page.pro_id, p_prestation_id, v_prestation ->> 'nom', p_debut, v_fin, v_cliente, v_prenom || ' ' || v_nom, v_email, v_telephone,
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
    'promotion_motif', case when v_remise > 0 then v_promo.motif end
  );
end;
$$;

revoke all on function public.reserver_en_ligne(text, uuid, timestamptz, text, text, text, text, text, jsonb) from public;
grant execute on function public.reserver_en_ligne(text, uuid, timestamptz, text, text, text, text, text, jsonb) to anon, authenticated;

-- ------------------------------------------------------------------
-- 4. Déclencheur des promotions : il laisse le prix calculé par reserver_en_ligne
-- ------------------------------------------------------------------
create or replace function public.rendez_vous_appliquer_promotion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
begin
  if current_setting('prestia.reservation', true) = 'oui' then
    return new;
  end if;
  new.promotion_id := null;
  new.promotion_motif := null;
  new.prix_initial_centimes := null;
  if new.prestation_id is null or not coalesce(new.en_ligne, false) then
    return new;
  end if;

  select * into v from public.promotion_en_cours(new.prestation_id, now());
  if not found then
    new.prix_centimes := (select prix_centimes from public.prestations where id = new.prestation_id);
    return new;
  end if;

  new.prix_initial_centimes := v.prix_initial;
  new.prix_centimes := v.prix_promo;
  new.promotion_id := v.promotion_id;
  new.promotion_motif := v.motif;
  return new;
end;
$$;

-- ------------------------------------------------------------------
-- 5. Insertion directe dans rendez_vous : réservée au professionnel
--    Les clients passent par reserver_en_ligne. L'ancienne règle (« with check (true) ») permettait
--    à n'importe qui d'ajouter un rendez-vous dans l'agenda de n'importe quel professionnel.
-- ------------------------------------------------------------------
drop policy if exists "Les clientes créent leurs propres rendez-vous" on public.rendez_vous;
drop policy if exists "Le pro ajoute ses rendez-vous" on public.rendez_vous;
create policy "Le pro ajoute ses rendez-vous" on public.rendez_vous
  for insert to authenticated
  with check (exists (select 1 from public.pros p where p.id = rendez_vous.pro_id and p.user_id = auth.uid()));
