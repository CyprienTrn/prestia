-- ==================================================================
-- Offres de prix sur les abonnements (prix barrés)
-- ------------------------------------------------------------------
-- • offres_abonnement : un prix réduit pour une formule et une facturation, pendant une période
--   (début, fin obligatoire). Créées par l'administration (tableau de bord Supabase).
--   Plusieurs offres en même temps sur la même formule : la moins chère s'applique.
-- • cycles : nombre de paiements au prix de l'offre (1 = le premier mois ou la première année) ;
--   null = tant que l'abonnement est renouvelé.
-- • cumulable_code : un code promo s'ajoute-t-il au prix de l'offre ? Sinon le code est refusé
--   pendant l'offre (motif « non_cumulable »).
-- • Le prix réduit est calculé par la base (prix_du_moment) : la page affiche le prix barré,
--   la commande enregistre le prix de base, l'offre et le prix payé.
--
-- Exemple (SQL Editor) : Signature à 19 € au lieu de 29 € les 3 premiers mois, jusqu'au 31 décembre.
--   insert into offres_abonnement (formule, periode, prix_centimes, libelle, cycles, fin)
--   values ('signature', 'mensuel', 1900, 'Offre de lancement', 3, '2026-12-31 23:59+01');
--
-- À appliquer après 20261202090000_paiement.sql. Rejouable sans risque.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Offres
-- ------------------------------------------------------------------
create table if not exists public.offres_abonnement (
  id uuid primary key default gen_random_uuid(),
  formule text not null,
  periode text not null,
  -- Prix payé pendant l'offre, en centimes (le prix de base reste celui de tarif_centimes).
  prix_centimes integer not null,
  libelle text not null,
  debut timestamptz not null default now(),
  fin timestamptz not null,
  cycles integer default 1,
  cumulable_code boolean not null default true,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  constraint offres_abonnement_formule check (formule in ('essentiel', 'signature')),
  constraint offres_abonnement_periode check (periode in ('mensuel', 'annuel')),
  constraint offres_abonnement_prix check (prix_centimes > 0 and prix_centimes < public.tarif_centimes(formule, periode)),
  constraint offres_abonnement_libelle check (char_length(btrim(libelle)) between 1 and 60),
  constraint offres_abonnement_dates check (fin > debut),
  constraint offres_abonnement_cycles check (cycles is null or cycles between 1 and 36)
);
create index if not exists offres_abonnement_actives_idx on public.offres_abonnement (formule, periode, fin) where actif;

alter table public.offres_abonnement enable row level security;
revoke all on public.offres_abonnement from anon, authenticated;

-- Offre en cours la plus avantageuse (null : prix de base).
create or replace function public.offre_en_cours(p_formule text, p_periode text)
returns public.offres_abonnement
language sql
stable
security definer
set search_path = public
as $$
  select o.* from public.offres_abonnement o
  where o.actif and o.formule = p_formule and o.periode = p_periode and o.debut <= now() and o.fin > now()
  order by o.prix_centimes, o.fin desc
  limit 1;
$$;

-- Prix de base, prix du moment et offre éventuelle.
create or replace function public.prix_du_moment(p_formule text, p_periode text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_base integer := public.tarif_centimes(p_formule, p_periode);
  o public.offres_abonnement;
begin
  if v_base is null then return null; end if;
  o := public.offre_en_cours(p_formule, p_periode);
  return jsonb_build_object(
    'formule', p_formule,
    'periode', p_periode,
    'prix_base_centimes', v_base,
    'prix_centimes', coalesce(o.prix_centimes, v_base),
    'offre', case when o.id is null then null else jsonb_build_object(
      'id', o.id, 'libelle', o.libelle, 'fin', o.fin, 'cycles', o.cycles, 'cumulable_code', o.cumulable_code) end
  );
end;
$$;

-- Les quatre prix affichés sur la page des formules (lisible par tous : ce sont des prix publics).
create or replace function public.offres_abonnement_publiques()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_agg(public.prix_du_moment(f, p) order by f, p)
  from unnest(array['essentiel', 'signature']) f, unnest(array['mensuel', 'annuel']) p;
$$;

-- ------------------------------------------------------------------
-- 2. Commandes : prix de base, offre et prix payé
-- ------------------------------------------------------------------
alter table public.commandes add column if not exists prix_base_centimes integer;
alter table public.commandes add column if not exists offre_id uuid references public.offres_abonnement(id) on delete set null;
alter table public.commandes add column if not exists offre_libelle text;
alter table public.commandes add column if not exists cycles_offre integer;
update public.commandes set prix_base_centimes = prix_centimes where prix_base_centimes is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commandes_prix_base') then
    alter table public.commandes add constraint commandes_prix_base check (prix_base_centimes is null or prix_base_centimes >= prix_centimes);
  end if;
end $$;

-- ------------------------------------------------------------------
-- 3. Codes promo : calculés sur le prix du moment
-- ------------------------------------------------------------------
create or replace function public.code_promo_evaluer(p_pro uuid, p_code text, p_formule text, p_periode text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.codes_promo;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_moment jsonb := public.prix_du_moment(p_formule, p_periode);
  v_prix integer := (v_moment ->> 'prix_centimes')::int;
  v_remise integer;
  v_motif text;
begin
  select * into c from public.codes_promo where code = v_code;
  if c.code is null or not c.actif then v_motif := 'inconnu';
  elsif c.debut > now() then v_motif := 'pas_encore';
  elsif c.fin <= now() then v_motif := 'expire';
  elsif not (p_formule = any(c.formules)) then v_motif := 'formule';
  elsif not (p_periode = any(c.periodes)) then v_motif := 'periode';
  elsif v_moment -> 'offre' <> 'null'::jsonb and not (v_moment #>> '{offre,cumulable_code}')::boolean then v_motif := 'non_cumulable';
  elsif exists (select 1 from public.commandes where pro_id = p_pro and code_promo = c.code and statut = 'payee') then v_motif := 'deja_utilise';
  elsif c.premiere_souscription and exists (select 1 from public.commandes where pro_id = p_pro and statut = 'payee') then v_motif := 'premiere_souscription';
  elsif c.utilisations_max is not null and (
    select count(*) from public.commandes
    where code_promo = c.code and pro_id <> p_pro
      and (statut = 'payee' or (statut = 'en_attente' and created_at > now() - interval '24 hours'))
  ) >= c.utilisations_max then v_motif := 'epuise';
  end if;

  if v_motif is not null then
    return jsonb_build_object('valide', false, 'motif', v_motif, 'code', v_code);
  end if;

  v_remise := least(v_prix, case when c.type = 'pourcentage' then round(v_prix * c.valeur / 100.0)::int else c.valeur end);
  return jsonb_build_object(
    'valide', true,
    'code', c.code,
    'libelle', c.libelle,
    'type', c.type,
    'valeur', c.valeur,
    'cycles', c.cycles,
    'fin', c.fin,
    'remise_centimes', v_remise
  );
end;
$$;

-- ------------------------------------------------------------------
-- 4. Aperçu et création de commande avec le prix du moment
-- ------------------------------------------------------------------
create or replace function public.apercu_commande(p_formule text, p_periode text, p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pro uuid := public.paiement_mon_pro();
  v_moment jsonb := public.prix_du_moment(p_formule, p_periode);
  v_prix integer;
  v_code jsonb;
  v_remise integer := 0;
begin
  if v_moment is null then raise exception 'choix_invalide' using errcode = 'P0001'; end if;
  v_prix := (v_moment ->> 'prix_centimes')::int;
  if nullif(btrim(coalesce(p_code, '')), '') is not null then
    perform public.code_promo_noter_essai(v_pro);
    v_code := public.code_promo_evaluer(v_pro, p_code, p_formule, p_periode);
    if (v_code ->> 'valide')::boolean then v_remise := (v_code ->> 'remise_centimes')::int; end if;
  end if;
  return jsonb_build_object(
    'formule', p_formule,
    'periode', p_periode,
    'prix_base_centimes', (v_moment ->> 'prix_base_centimes')::int,
    'offre', v_moment -> 'offre',
    'prix_centimes', v_prix,
    'remise_centimes', v_remise,
    'total_centimes', v_prix - v_remise,
    'code', v_code
  );
end;
$$;

create or replace function public.commande_json(c public.commandes)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', c.id,
    'formule', c.formule,
    'periode', c.periode,
    'prix_base_centimes', coalesce(c.prix_base_centimes, c.prix_centimes),
    'offre_libelle', c.offre_libelle,
    'cycles_offre', c.cycles_offre,
    'prix_centimes', c.prix_centimes,
    'remise_centimes', c.remise_centimes,
    'total_centimes', c.total_centimes,
    'cycles_remise', c.cycles_remise,
    'code_promo', c.code_promo,
    'statut', c.statut,
    'fournisseur', c.fournisseur,
    'created_at', c.created_at,
    'payee_at', c.payee_at,
    'jusqua', (select a.jusqua from public.abonnements a where a.pro_id = c.pro_id and c.statut = 'payee')
  );
$$;

create or replace function public.creer_commande(p_formule text, p_periode text, p_code text default null, p_nom_facture text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pro uuid := public.paiement_mon_pro();
  v_moment jsonb := public.prix_du_moment(p_formule, p_periode);
  v_prix integer;
  v_code jsonb;
  v_remise integer := 0;
  v_cycles integer := 0;
  v_id uuid;
  c public.commandes;
begin
  if v_moment is null then raise exception 'choix_invalide' using errcode = 'P0001'; end if;
  v_prix := (v_moment ->> 'prix_centimes')::int;

  perform pg_advisory_xact_lock(hashtext('commande:' || v_pro));

  if nullif(btrim(coalesce(p_code, '')), '') is not null then
    perform public.code_promo_noter_essai(v_pro);
    v_code := public.code_promo_evaluer(v_pro, p_code, p_formule, p_periode);
    if not (v_code ->> 'valide')::boolean then
      raise exception '%', 'code_' || (v_code ->> 'motif') using errcode = 'P0001';
    end if;
    v_remise := (v_code ->> 'remise_centimes')::int;
    v_cycles := (v_code ->> 'cycles')::int;
  end if;

  update public.commandes set statut = 'annulee', maj_at = now() where pro_id = v_pro and statut = 'en_attente';

  insert into public.commandes (
    pro_id, formule, periode, prix_base_centimes, offre_id, offre_libelle, cycles_offre,
    prix_centimes, code_promo, remise_centimes, total_centimes, cycles_remise, nom_facture, fournisseur)
  values (
    v_pro, p_formule, p_periode, (v_moment ->> 'prix_base_centimes')::int,
    (v_moment #>> '{offre,id}')::uuid, v_moment #>> '{offre,libelle}',
    case when v_moment -> 'offre' <> 'null'::jsonb then (v_moment #>> '{offre,cycles}')::int end,
    v_prix, v_code ->> 'code', v_remise, v_prix - v_remise, v_cycles,
    left(btrim(coalesce(p_nom_facture, '')), 120), case when v_prix - v_remise = 0 then 'gratuit' else 'manuel' end)
  returning id into v_id;

  if v_prix - v_remise = 0 then
    perform public.activer_commande(v_id);
  end if;

  select * into c from public.commandes where id = v_id;
  return public.commande_json(c);
end;
$$;

-- ------------------------------------------------------------------
-- 5. Droits
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array['public.offre_en_cours(text, text)', 'public.prix_du_moment(text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  revoke all on function public.offres_abonnement_publiques() from public;
  grant execute on function public.offres_abonnement_publiques() to anon, authenticated;
end $$;
