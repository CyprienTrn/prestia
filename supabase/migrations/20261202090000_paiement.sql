-- ==================================================================
-- Paiement de l'abonnement et codes promo
-- ------------------------------------------------------------------
-- • codes_promo : créés par l'administration (tableau de bord Supabase), jamais depuis l'application.
--   Chaque code a une période de validité (début, fin), peut viser une formule ou une facturation,
--   un nombre de paiements remisés, un nombre d'utilisations maximum, ou les premières souscriptions.
-- • commandes : ce que le pro achète. Le prix et la remise sont toujours calculés ici, jamais par le navigateur.
-- • activer_commande : passe la commande en payée et active la formule (abonnements).
--   Appelée aujourd'hui pour les commandes à 0 € (code à 100 %) et par l'administration ;
--   demain par le webhook Stripe (voir src/lib/paiementService.ts).
--
-- Exemple de code (SQL Editor) :
--   insert into codes_promo (code, libelle, type, valeur, cycles, fin, formules)
--   values ('LANCEMENT', 'Offre de lancement', 'pourcentage', 50, 3, '2027-01-31 23:59+01', array['signature']);
--
-- Rejouable sans risque. À appliquer après 20261127090000_abonnement.sql.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Tarifs (en centimes) : mêmes montants que TARIFS dans src/lib/abonnement.ts
-- ------------------------------------------------------------------
create or replace function public.tarif_centimes(p_formule text, p_periode text)
returns integer
language sql
immutable
as $$
  select case p_formule || ':' || p_periode
    when 'essentiel:mensuel' then 1900
    when 'essentiel:annuel' then 19000
    when 'signature:mensuel' then 2900
    when 'signature:annuel' then 29000
  end;
$$;

-- ------------------------------------------------------------------
-- 2. Codes promo
-- ------------------------------------------------------------------
create table if not exists public.codes_promo (
  code text primary key,
  -- Affiché au pro (« Offre de lancement »).
  libelle text not null default '',
  type text not null,
  -- pourcentage : 1 à 100 ; montant : en centimes.
  valeur integer not null,
  formules text[] not null default array['essentiel', 'signature'],
  periodes text[] not null default array['mensuel', 'annuel'],
  -- Nombre de paiements remisés : 1 = le premier mois (ou la première année).
  cycles integer not null default 1,
  debut timestamptz not null default now(),
  fin timestamptz not null,
  -- null : sans limite.
  utilisations_max integer,
  -- Réservé aux pros qui n'ont encore jamais payé d'abonnement.
  premiere_souscription boolean not null default false,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  constraint codes_promo_format check (code ~ '^[A-Z0-9_-]{3,32}$'),
  constraint codes_promo_type check (type in ('pourcentage', 'montant')),
  constraint codes_promo_valeur check ((type = 'pourcentage' and valeur between 1 and 100) or (type = 'montant' and valeur > 0)),
  constraint codes_promo_formules check (formules <@ array['essentiel', 'signature'] and cardinality(formules) > 0),
  constraint codes_promo_periodes check (periodes <@ array['mensuel', 'annuel'] and cardinality(periodes) > 0),
  constraint codes_promo_cycles check (cycles between 1 and 36),
  constraint codes_promo_dates check (fin > debut),
  constraint codes_promo_max check (utilisations_max is null or utilisations_max > 0),
  constraint codes_promo_libelle check (char_length(libelle) <= 80)
);

-- Essais de codes, pour freiner qui voudrait les deviner.
create table if not exists public.codes_promo_essais (
  pro_id uuid not null references public.pros(id) on delete cascade,
  le timestamptz not null default now()
);
create index if not exists codes_promo_essais_idx on public.codes_promo_essais (pro_id, le desc);

-- ------------------------------------------------------------------
-- 3. Commandes
-- ------------------------------------------------------------------
create table if not exists public.commandes (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros(id) on delete cascade,
  formule text not null,
  periode text not null,
  prix_centimes integer not null,
  code_promo text references public.codes_promo(code) on update cascade on delete set null,
  remise_centimes integer not null default 0,
  total_centimes integer not null,
  -- Paiements remisés par le code (0 sans code).
  cycles_remise integer not null default 0,
  statut text not null default 'en_attente',
  -- manuel : lien de paiement envoyé par l'équipe ; stripe : paiement en ligne ; gratuit : total à 0 €.
  fournisseur text not null default 'manuel',
  reference_externe text,
  nom_facture text not null default '',
  created_at timestamptz not null default now(),
  maj_at timestamptz not null default now(),
  payee_at timestamptz,
  constraint commandes_formule check (formule in ('essentiel', 'signature')),
  constraint commandes_periode check (periode in ('mensuel', 'annuel')),
  constraint commandes_statut check (statut in ('en_attente', 'payee', 'annulee')),
  constraint commandes_montants check (prix_centimes > 0 and remise_centimes between 0 and prix_centimes and total_centimes = prix_centimes - remise_centimes),
  constraint commandes_nom_facture check (char_length(nom_facture) <= 120)
);
create index if not exists commandes_pro_idx on public.commandes (pro_id, created_at desc);
create index if not exists commandes_code_idx on public.commandes (code_promo) where code_promo is not null;

alter table public.codes_promo enable row level security;
alter table public.codes_promo_essais enable row level security;
alter table public.commandes enable row level security;

drop policy if exists "commandes : les miennes" on public.commandes;
create policy "commandes : les miennes" on public.commandes
  for select to authenticated
  using (pro_id in (select id from public.pros where user_id = auth.uid()));

revoke all on public.codes_promo, public.codes_promo_essais from anon, authenticated;
revoke insert, update, delete on public.commandes from anon, authenticated;
revoke all on public.commandes from anon;

-- ------------------------------------------------------------------
-- 4. Évaluer un code pour une commande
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
  v_prix integer := public.tarif_centimes(p_formule, p_periode);
  v_remise integer;
  v_motif text;
begin
  select * into c from public.codes_promo where code = v_code;
  if c.code is null or not c.actif then v_motif := 'inconnu';
  elsif c.debut > now() then v_motif := 'pas_encore';
  elsif c.fin <= now() then v_motif := 'expire';
  elsif not (p_formule = any(c.formules)) then v_motif := 'formule';
  elsif not (p_periode = any(c.periodes)) then v_motif := 'periode';
  elsif exists (select 1 from public.commandes where pro_id = p_pro and code_promo = c.code and statut = 'payee') then v_motif := 'deja_utilise';
  elsif c.premiere_souscription and exists (select 1 from public.commandes where pro_id = p_pro and statut = 'payee') then v_motif := 'premiere_souscription';
  elsif c.utilisations_max is not null and (
    -- Payées, ou en attente depuis moins de 24 h (réservées), hors celles de ce pro.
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

-- Pro connecté (et contrôle du nombre d'essais de codes).
create or replace function public.paiement_mon_pro()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v uuid;
begin
  select id into v from public.pros where user_id = auth.uid() limit 1;
  if v is null then raise exception 'pro_introuvable' using errcode = 'P0001'; end if;
  return v;
end;
$$;

create or replace function public.code_promo_noter_essai(p_pro uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.codes_promo_essais where pro_id = p_pro and le > now() - interval '1 hour') >= 20 then
    raise exception 'trop_essais' using errcode = 'P0001';
  end if;
  insert into public.codes_promo_essais (pro_id) values (p_pro);
  delete from public.codes_promo_essais where pro_id = p_pro and le < now() - interval '1 day';
end;
$$;

-- ------------------------------------------------------------------
-- 5. Aperçu (récapitulatif de la page de paiement)
-- ------------------------------------------------------------------
create or replace function public.apercu_commande(p_formule text, p_periode text, p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pro uuid := public.paiement_mon_pro();
  v_prix integer := public.tarif_centimes(p_formule, p_periode);
  v_code jsonb;
  v_remise integer := 0;
begin
  if v_prix is null then raise exception 'choix_invalide' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_code, '')), '') is not null then
    perform public.code_promo_noter_essai(v_pro);
    v_code := public.code_promo_evaluer(v_pro, p_code, p_formule, p_periode);
    if (v_code ->> 'valide')::boolean then v_remise := (v_code ->> 'remise_centimes')::int; end if;
  end if;
  return jsonb_build_object(
    'formule', p_formule,
    'periode', p_periode,
    'prix_centimes', v_prix,
    'remise_centimes', v_remise,
    'total_centimes', v_prix - v_remise,
    'code', v_code
  );
end;
$$;

-- ------------------------------------------------------------------
-- 6. Activation (paiement reçu, ou commande gratuite)
-- ------------------------------------------------------------------
create or replace function public.activer_commande(p_commande uuid, p_reference text default null, p_fournisseur text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.commandes;
  a public.abonnements;
  v_duree interval;
  v_depart timestamptz;
  v_jusqua timestamptz;
begin
  select * into c from public.commandes where id = p_commande for update;
  if c.id is null then raise exception 'commande_introuvable' using errcode = 'P0001'; end if;
  if c.statut = 'payee' then
    return jsonb_build_object('id', c.id, 'statut', c.statut, 'jusqua', (select jusqua from public.abonnements where pro_id = c.pro_id));
  end if;
  if c.statut <> 'en_attente' then raise exception 'commande_annulee' using errcode = 'P0001'; end if;

  v_duree := case when c.periode = 'annuel' then interval '1 year' else interval '1 month' end;
  select * into a from public.abonnements where pro_id = c.pro_id for update;
  -- Même formule encore en cours : la nouvelle période s'ajoute à la fin de l'actuelle.
  v_depart := case when a.formule = c.formule and a.jusqua > now() then a.jusqua else now() end;
  v_jusqua := v_depart + v_duree;

  insert into public.abonnements (pro_id, formule, jusqua, maj_at) values (c.pro_id, c.formule, v_jusqua, now())
  on conflict (pro_id) do update set formule = excluded.formule, jusqua = excluded.jusqua, maj_at = now();

  update public.commandes
  set statut = 'payee', payee_at = now(), maj_at = now(),
      reference_externe = coalesce(p_reference, reference_externe),
      fournisseur = coalesce(p_fournisseur, fournisseur)
  where id = c.id;

  -- Les anciennes demandes d'activation sont satisfaites.
  update public.demandes_formule set traitee = true where pro_id = c.pro_id and not traitee and formule = c.formule;

  return jsonb_build_object('id', c.id, 'statut', 'payee', 'jusqua', v_jusqua);
end;
$$;

-- ------------------------------------------------------------------
-- 7. Commande du pro
-- ------------------------------------------------------------------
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
  v_prix integer := public.tarif_centimes(p_formule, p_periode);
  v_code jsonb;
  v_remise integer := 0;
  v_cycles integer := 0;
  v_id uuid;
  c public.commandes;
begin
  if v_prix is null then raise exception 'choix_invalide' using errcode = 'P0001'; end if;

  -- Une seule demande en cours au plus pour un même pro (sérialise les doubles clics).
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

  -- La nouvelle commande remplace celle qui attendait encore son paiement.
  update public.commandes set statut = 'annulee', maj_at = now() where pro_id = v_pro and statut = 'en_attente';

  insert into public.commandes (pro_id, formule, periode, prix_centimes, code_promo, remise_centimes, total_centimes, cycles_remise, nom_facture, fournisseur)
  values (v_pro, p_formule, p_periode, v_prix, v_code ->> 'code', v_remise, v_prix - v_remise, v_cycles,
          left(btrim(coalesce(p_nom_facture, '')), 120), case when v_prix - v_remise = 0 then 'gratuit' else 'manuel' end)
  returning id into v_id;

  -- Rien à régler : la formule est active tout de suite.
  if v_prix - v_remise = 0 then
    perform public.activer_commande(v_id);
  end if;

  select * into c from public.commandes where id = v_id;
  return public.commande_json(c);
end;
$$;

create or replace function public.annuler_commande(p_commande uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.commandes set statut = 'annulee', maj_at = now()
  where id = p_commande and statut = 'en_attente' and pro_id = public.paiement_mon_pro();
  if not found then raise exception 'commande_introuvable' using errcode = 'P0001'; end if;
end;
$$;

-- Formule du pro connecté, avec sa commande en attente de paiement.
create or replace function public.ma_formule()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'formule', public.formule_active(p.id),
    'jusqua', (select a.jusqua from public.abonnements a where a.pro_id = p.id),
    'demande', (
      select jsonb_build_object('formule', d.formule, 'periode', d.periode, 'le', d.created_at)
      from public.demandes_formule d
      where d.pro_id = p.id and not d.traitee and d.formule <> public.formule_active(p.id)
      order by d.created_at desc
      limit 1
    ),
    'commande', (
      select public.commande_json(c)
      from public.commandes c
      where c.pro_id = p.id and c.statut = 'en_attente'
      order by c.created_at desc
      limit 1
    ),
    'deja_paye', exists (select 1 from public.commandes c where c.pro_id = p.id and c.statut = 'payee')
  )
  from public.pros p
  where p.user_id = auth.uid()
  limit 1;
$$;

-- ------------------------------------------------------------------
-- 8. Droits
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.code_promo_evaluer(uuid, text, text, text)',
    'public.code_promo_noter_essai(uuid)',
    'public.paiement_mon_pro()',
    'public.commande_json(public.commandes)',
    'public.activer_commande(uuid, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  -- Activation : l'administration et, demain, le webhook de paiement (clé de service).
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.activer_commande(uuid, text, text) to service_role;
  end if;

  foreach f in array array[
    'public.apercu_commande(text, text, text)',
    'public.creer_commande(text, text, text, text)',
    'public.annuler_commande(uuid)',
    'public.ma_formule()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
