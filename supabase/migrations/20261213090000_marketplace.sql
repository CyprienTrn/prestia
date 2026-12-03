-- ==================================================================
-- Marketplace : annuaire public des professionnels et position sur la carte. Rejouable sans erreur.
--
-- - reglages_pro reçoit la position calculée par la fonction geocoder-pros (Géoplateforme de l'IGN) :
--   geo_lat, geo_lng, geo_precision (« adresse » ou « commune »), geo_cle (ce qui a été géocodé),
--   geo_echecs et geo_maj_le.
-- - Adresse affichée par un pro en salon : l'adresse est géocodée (point précis).
--   Sinon (à domicile, déplacement, adresse masquée) : seule la commune est géocodée, et l'annuaire
--   publie un point décalé de 250 m à 1,15 km, toujours dans la même direction pour un même pro.
--   L'adresse exacte n'est jamais envoyée au géocodage dans ce cas, ni publiée.
-- - Dès que l'adresse, la commune ou son affichage change, la position est effacée dans la même
--   transaction (déclencheur), puis recalculée au passage suivant de geocoder-pros.
-- - marketplace_annuaire() : tout l'annuaire en une requête (lisible sans compte).
-- - geo_a_traiter(), geo_enregistrer(), geo_echec() : réservées à la fonction geocoder-pros
--   (clé de service).
-- ==================================================================

alter table public.reglages_pro add column if not exists geo_lat double precision;
alter table public.reglages_pro add column if not exists geo_lng double precision;
alter table public.reglages_pro add column if not exists geo_precision text;
alter table public.reglages_pro add column if not exists geo_cle text;
alter table public.reglages_pro add column if not exists geo_echecs integer not null default 0;
alter table public.reglages_pro add column if not exists geo_maj_le timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reglages_pro_geo_precision_check') then
    alter table public.reglages_pro
      add constraint reglages_pro_geo_precision_check check (geo_precision is null or geo_precision in ('adresse', 'commune'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reglages_pro_geo_coordonnees_check') then
    alter table public.reglages_pro
      add constraint reglages_pro_geo_coordonnees_check check (
        (geo_lat is null and geo_lng is null)
        or (geo_lat between -90 and 90 and geo_lng between -180 and 180)
      );
  end if;
end $$;

comment on column public.reglages_pro.geo_cle is
  'Empreinte de ce qui a été géocodé (adresse ou commune) : la position ne vaut que tant qu''elle correspond.';

-- ------------------------------------------------------------------
-- Ce qui doit être géocodé pour un pro : l'adresse (salon, adresse affichée) ou la commune seule.
-- ------------------------------------------------------------------
create or replace function public.geo_precision_voulue(p_type_lieu text, p_adresse text, p_afficher_adresse boolean)
returns text
language sql
immutable
as $$
  select case
    when coalesce(p_type_lieu, 'salon') = 'salon' and coalesce(p_afficher_adresse, false) and btrim(coalesce(p_adresse, '')) <> ''
      then 'adresse'
    else 'commune'
  end;
$$;

create or replace function public.geo_cle_de(
  p_type_lieu text,
  p_adresse text,
  p_afficher_adresse boolean,
  p_code_postal text,
  p_ville text
)
returns text
language sql
immutable
as $$
  select md5(
    case public.geo_precision_voulue(p_type_lieu, p_adresse, p_afficher_adresse)
      when 'adresse' then 'adresse|' || lower(btrim(coalesce(p_adresse, '')))
      else 'commune'
    end
    || '|' || lower(btrim(coalesce(p_code_postal, '')))
    || '|' || lower(btrim(coalesce(p_ville, '')))
  );
$$;

-- ------------------------------------------------------------------
-- Les colonnes geo_* ne s'écrivent que par la fonction geocoder-pros (clé de service) :
-- un pro ou un visiteur qui tente de les modifier garde les valeurs d'avant.
-- Adresse, commune ou affichage modifiés : position effacée aussitôt.
-- ------------------------------------------------------------------
create or replace function public.geo_proteger_et_effacer()
returns trigger
language plpgsql
as $$
declare
  v_client boolean := current_user in ('anon', 'authenticated');
begin
  if tg_op = 'INSERT' then
    if v_client then
      new.geo_lat := null;
      new.geo_lng := null;
      new.geo_precision := null;
      new.geo_cle := null;
      new.geo_echecs := 0;
      new.geo_maj_le := null;
    end if;
    return new;
  end if;

  if v_client then
    new.geo_lat := old.geo_lat;
    new.geo_lng := old.geo_lng;
    new.geo_precision := old.geo_precision;
    new.geo_cle := old.geo_cle;
    new.geo_echecs := old.geo_echecs;
    new.geo_maj_le := old.geo_maj_le;
  end if;

  if public.geo_cle_de(new.type_lieu, new.adresse, new.afficher_adresse, new.code_postal, new.ville)
     is distinct from public.geo_cle_de(old.type_lieu, old.adresse, old.afficher_adresse, old.code_postal, old.ville) then
    new.geo_lat := null;
    new.geo_lng := null;
    new.geo_precision := null;
    new.geo_cle := null;
    new.geo_echecs := 0;
    new.geo_maj_le := null;
  end if;
  return new;
end;
$$;

drop trigger if exists reglages_pro_geo on public.reglages_pro;
create trigger reglages_pro_geo
before insert or update on public.reglages_pro
for each row execute function public.geo_proteger_et_effacer();

create index if not exists reglages_pro_geo_a_traiter_idx on public.reglages_pro (geo_maj_le nulls first) where geo_lat is null;

-- ------------------------------------------------------------------
-- File du géocodage : les pros visibles sans position à jour. L'adresse n'est transmise
-- que si elle doit être géocodée (salon, adresse affichée).
-- ------------------------------------------------------------------
create or replace function public.geo_a_traiter(p_limite integer default 25)
returns table (pro_id uuid, cle text, precision_voulue text, adresse text, code_postal text, ville text)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.pro_id,
    public.geo_cle_de(r.type_lieu, r.adresse, r.afficher_adresse, r.code_postal, r.ville),
    public.geo_precision_voulue(r.type_lieu, r.adresse, r.afficher_adresse),
    case when public.geo_precision_voulue(r.type_lieu, r.adresse, r.afficher_adresse) = 'adresse' then btrim(r.adresse) else '' end,
    btrim(coalesce(r.code_postal, '')),
    btrim(coalesce(r.ville, ''))
  from public.reglages_pro r
  where coalesce(r.visible_annuaire, true)
    and (btrim(coalesce(r.ville, '')) <> '' or btrim(coalesce(r.code_postal, '')) <> '')
    and lower(btrim(coalesce(r.ville, ''))) <> 'à configurer'
    and (r.geo_lat is null or r.geo_cle is distinct from public.geo_cle_de(r.type_lieu, r.adresse, r.afficher_adresse, r.code_postal, r.ville))
    and (r.geo_echecs < 5 or r.geo_cle is distinct from public.geo_cle_de(r.type_lieu, r.adresse, r.afficher_adresse, r.code_postal, r.ville))
  order by r.geo_maj_le nulls first, r.pro_id
  limit greatest(1, least(coalesce(p_limite, 25), 200));
$$;

-- ------------------------------------------------------------------
-- Position trouvée. Ignorée (false) si l'adresse a changé entre-temps (clé différente).
-- Une adresse demandée « à la commune » reste à la commune, quoi qu'envoie l'appelant.
-- ------------------------------------------------------------------
create or replace function public.geo_enregistrer(
  p_pro_id uuid,
  p_cle text,
  p_lat double precision,
  p_lng double precision,
  p_precision text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_voulue text;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Coordonnées invalides' using errcode = '22023';
  end if;
  if p_precision not in ('adresse', 'commune') then
    raise exception 'Précision invalide : %', p_precision using errcode = '22023';
  end if;

  select public.geo_precision_voulue(type_lieu, adresse, afficher_adresse) into v_voulue
  from public.reglages_pro
  where pro_id = p_pro_id
    and public.geo_cle_de(type_lieu, adresse, afficher_adresse, code_postal, ville) = p_cle;
  if not found then
    return false;
  end if;

  update public.reglages_pro
  set geo_lat = p_lat,
      geo_lng = p_lng,
      geo_precision = case when v_voulue = 'commune' then 'commune' else p_precision end,
      geo_cle = p_cle,
      geo_echecs = 0,
      geo_maj_le = now()
  where pro_id = p_pro_id;
  return true;
end;
$$;

-- Adresse et commune introuvables : après 5 échecs, le pro n'est plus retenté jusqu'à ce qu'il change d'adresse.
create or replace function public.geo_echec(p_pro_id uuid, p_cle text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_echecs integer;
begin
  update public.reglages_pro
  set geo_echecs = geo_echecs + 1,
      geo_cle = p_cle,
      geo_maj_le = now()
  where pro_id = p_pro_id
    and public.geo_cle_de(type_lieu, adresse, afficher_adresse, code_postal, ville) = p_cle
  returning geo_echecs into v_echecs;
  return coalesce(v_echecs, 0);
end;
$$;

revoke all on function public.geo_a_traiter(integer) from public, anon, authenticated;
revoke all on function public.geo_enregistrer(uuid, text, double precision, double precision, text) from public, anon, authenticated;
revoke all on function public.geo_echec(uuid, text) from public, anon, authenticated;
grant execute on function public.geo_a_traiter(integer) to service_role;
grant execute on function public.geo_enregistrer(uuid, text, double precision, double precision, text) to service_role;
grant execute on function public.geo_echec(uuid, text) to service_role;

-- ------------------------------------------------------------------
-- Point publié : exact pour une adresse affichée, décalé (250 m à 1,15 km, direction propre au pro)
-- pour une commune.
-- ------------------------------------------------------------------
create or replace function public.geo_point_public(p_pro_id uuid, p_lat double precision, p_lng double precision, p_precision text)
returns jsonb
language sql
immutable
as $$
  with decalage as (
    select
      radians(abs(hashtext(p_pro_id::text || ':angle')) % 360) as angle,
      250 + abs(hashtext(p_pro_id::text || ':distance')) % 901 as metres
  )
  select case
    when p_lat is null or p_lng is null then null
    when p_precision = 'adresse' then jsonb_build_object('lat', round(p_lat::numeric, 6), 'lng', round(p_lng::numeric, 6), 'precision', 'adresse')
    else (
      select jsonb_build_object(
        'lat', round((p_lat + metres * cos(angle) / 111320.0)::numeric, 5),
        'lng', round((p_lng + metres * sin(angle) / (111320.0 * greatest(cos(radians(p_lat)), 0.01)))::numeric, 5),
        'precision', 'commune'
      )
      from decalage
    )
  end;
$$;

-- ------------------------------------------------------------------
-- Annuaire public : une ligne par pro visible, sans adresse ni coordonnées privées.
-- ------------------------------------------------------------------
create or replace function public.marketplace_annuaire()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  v_promos jsonb := '[]'::jsonb;
  v_pages boolean := to_regclass('public.pages_publiques') is not null;
  v_resultat jsonb;
begin
  -- Pros publiés : page en ligne (vue pages_publiques quand elle existe), visibles dans l'annuaire.
  if v_pages then
    execute $q$
      select coalesce(array_agg(r.pro_id), '{}')
      from public.reglages_pro r
      where coalesce(r.visible_annuaire, true)
        and btrim(coalesce(r.slug, '')) <> ''
        and exists (select 1 from public.pages_publiques pp where pp.pro_id = r.pro_id)
    $q$ into v_ids;
  else
    select coalesce(array_agg(r.pro_id), '{}') into v_ids
    from public.reglages_pro r
    where coalesce(r.visible_annuaire, true) and btrim(coalesce(r.slug, '')) <> '';
  end if;

  -- Promotions en cours, en un appel (fonction des promotions, si elle est installée).
  if to_regprocedure('public.promotions_publiques(uuid[])') is not null and cardinality(v_ids) > 0 then
    begin
      execute 'select public.promotions_publiques($1)' into v_promos using v_ids;
    exception when others then
      v_promos := '[]'::jsonb;
    end;
  end if;

  with promos as (
    select
      pr.pro_id,
      pr.id as prestation_id,
      e ->> 'motif' as motif,
      e ->> 'type' as type,
      (e ->> 'valeur')::numeric as valeur,
      e ->> 'fin' as fin,
      (e ->> 'prix')::integer as prix,
      (e ->> 'prix_initial')::integer as prix_initial
    from jsonb_array_elements(coalesce(v_promos, '[]'::jsonb)) e
    join public.prestations pr on pr.id = (e ->> 'prestation_id')::uuid
  ),
  meilleure_promo as (
    select distinct on (pro_id) *
    from promos
    order by pro_id, (prix_initial - prix) desc, motif
  ),
  prix as (
    -- Prix de départ : la prestation la moins chère, à son prix réduit s'il y a une promotion.
    select p.pro_id, min(coalesce(pm.prix, p.prix_centimes)) as prix_min
    from public.prestations p
    left join promos pm on pm.prestation_id = p.id
    where p.pro_id = any (v_ids)
      and coalesce(p.visible, true)
      and not coalesce(p.archivee, false)
    group by p.pro_id
  ),
  photos as (
    select pro_id, jsonb_agg(coalesce(nullif(chemin_vignette, ''), chemin) order by rang) filter (where rang <= 6) as chemins, count(*) as nombre
    from (
      select
        re.pro_id, re.chemin, re.chemin_vignette,
        row_number() over (partition by re.pro_id order by re.a_la_une desc, re.ordre_une, re.created_at desc) as rang
      from public.realisations re
      where re.pro_id = any (v_ids) and coalesce(re.visible, true)
    ) t
    group by pro_id
  )
  select coalesce(jsonb_agg(ligne order by ligne ->> 'nom_atelier'), '[]'::jsonb) into v_resultat
  from (
    select jsonb_build_object(
      'slug', r.slug,
      'nom_atelier', coalesce(nullif(btrim(r.nom_atelier), ''), pr.nom),
      'teinte', coalesce(nullif(r.teinte, ''), '#7A2E4D'),
      'photo_profil', nullif(r.photo_profil_path, ''),
      'photos', coalesce(ph.chemins, '[]'::jsonb),
      'nb_photos', coalesce(ph.nombre, 0),
      'description', coalesce(r.description, ''),
      'specialites', to_jsonb(coalesce(r.specialites, '{}'::text[])),
      'type_lieu', coalesce(r.type_lieu, 'salon'),
      'quartier', coalesce(r.quartier, ''),
      'ville', coalesce(r.ville, ''),
      'code_postal', coalesce(r.code_postal, ''),
      'rayon_km', case when r.type_lieu = 'deplacement' then r.rayon_km end,
      'prix_min_centimes', coalesce(px.prix_min, 0),
      'promo', case when mp.pro_id is null then null else jsonb_build_object(
        'motif', mp.motif, 'type', mp.type, 'valeur', mp.valeur, 'fin', mp.fin,
        'prix', mp.prix, 'prix_initial', mp.prix_initial
      ) end,
      'cree_le', pr.created_at,
      'position', case
        when r.geo_cle is not distinct from public.geo_cle_de(r.type_lieu, r.adresse, r.afficher_adresse, r.code_postal, r.ville)
          then public.geo_point_public(
            r.pro_id, r.geo_lat, r.geo_lng,
            case when public.geo_precision_voulue(r.type_lieu, r.adresse, r.afficher_adresse) = 'adresse' then r.geo_precision else 'commune' end
          )
      end
    ) as ligne
    from public.reglages_pro r
    join public.pros pr on pr.id = r.pro_id
    left join prix px on px.pro_id = r.pro_id
    left join meilleure_promo mp on mp.pro_id = r.pro_id
    left join photos ph on ph.pro_id = r.pro_id
    where r.pro_id = any (v_ids)
  ) lignes;

  return v_resultat;
end;
$$;

revoke all on function public.marketplace_annuaire() from public;
grant execute on function public.marketplace_annuaire() to anon, authenticated, service_role;
