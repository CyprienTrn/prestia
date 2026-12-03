-- ==================================================================
-- Paiement des abonnements avec Stripe.
--
-- Parcours : le pro valide sa commande (creer_commande), la fonction « paiement-stripe » ouvre une
-- page de paiement Stripe (Checkout, abonnement), puis le webhook « stripe-webhook » tient la base à jour.
--
-- La base reste la seule à connaître les prix : Stripe facture le prix habituel, et le webhook retire,
-- facture par facture, la remise prévue (offre du moment, code promo) pendant le nombre de paiements prévu.
--
-- 1. Commandes : colonnes Stripe et remise du code figée à la commande.
-- 2. Tables : clients Stripe, factures, événements reçus (un événement n'est traité qu'une fois).
-- 3. Montant de chaque paiement (échéancier).
-- 4. Fonctions du webhook et de la fonction de paiement (clé de service uniquement).
-- 5. Côté pro : état d'une commande, abonnement en cours.
-- 6. creer_commande : une commande à 0 € passe aussi par Stripe (la carte sert aux paiements suivants).
-- Rejouable sans risque. Nécessite 20261202090000_paiement.sql et 20261203090000_offres_abonnement.sql.
-- ==================================================================

-- ------------------------------------------------------------------
-- 1. Commandes
-- ------------------------------------------------------------------
alter table public.commandes add column if not exists code_type text;
alter table public.commandes add column if not exists code_valeur integer;
alter table public.commandes add column if not exists stripe_client text;
alter table public.commandes add column if not exists stripe_abonnement text;
alter table public.commandes add column if not exists stripe_session text;
-- État de l'abonnement chez Stripe : active, past_due, canceled…
alter table public.commandes add column if not exists stripe_statut text;
-- Le pro a demandé l'arrêt à la fin de la période en cours.
alter table public.commandes add column if not exists stripe_arret_prevu boolean not null default false;
-- Formule déjà payée jusqu'à cette date (hors Stripe) : le premier prélèvement attend cette date.
alter table public.commandes add column if not exists debut_differe timestamptz;

create unique index if not exists commandes_stripe_abonnement_idx on public.commandes (stripe_abonnement) where stripe_abonnement is not null;

comment on column public.commandes.code_type is 'Type du code promo au moment de la commande (pourcentage ou montant) : la remise des paiements suivants ne change pas si le code est modifié.';

-- Le type et la valeur du code sont figés à la création de la commande.
create or replace function public.commandes_figer_code()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.code_promo is not null and new.code_type is null then
    select c.type, c.valeur into new.code_type, new.code_valeur from public.codes_promo c where c.code = new.code_promo;
  end if;
  return new;
end;
$$;

drop trigger if exists commandes_figer_code on public.commandes;
create trigger commandes_figer_code
  before insert on public.commandes
  for each row execute function public.commandes_figer_code();

-- Commandes déjà passées : on fige ce qui est encore connu.
update public.commandes c
set code_type = p.type, code_valeur = p.valeur
from public.codes_promo p
where c.code_promo = p.code and c.code_type is null;

-- ------------------------------------------------------------------
-- 2. Tables propres à Stripe (lisibles seulement par les fonctions ci-dessous)
-- ------------------------------------------------------------------
create table if not exists public.stripe_clients (
  pro_id uuid primary key references public.pros(id) on delete cascade,
  client text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_factures (
  id text primary key,
  commande_id uuid not null references public.commandes(id) on delete cascade,
  -- 0 : facture d'attente à 0 € (début différé) ; 1 : premier paiement ; 2 : renouvellement suivant…
  cycle integer not null,
  montant_du integer not null,
  statut text not null default 'creee',
  montant_paye integer,
  debut timestamptz,
  fin timestamptz,
  url text,
  pdf text,
  created_at timestamptz not null default now(),
  maj_at timestamptz not null default now(),
  constraint stripe_factures_statut check (statut in ('creee', 'payee', 'echouee')),
  constraint stripe_factures_cycle unique (commande_id, cycle)
);

create table if not exists public.stripe_evenements (
  id text primary key,
  type text not null,
  recu_le timestamptz not null default now()
);

alter table public.stripe_clients enable row level security;
alter table public.stripe_factures enable row level security;
alter table public.stripe_evenements enable row level security;
revoke all on public.stripe_clients, public.stripe_factures, public.stripe_evenements from anon, authenticated;

-- ------------------------------------------------------------------
-- 3. Montant du paiement n° p_cycle (1 = le premier)
--    Même règle que l'échéancier affiché (src/lib/paiement.ts) : le prix de l'offre pendant ses paiements,
--    puis le prix habituel ; la remise du code s'applique pendant ses propres paiements.
-- ------------------------------------------------------------------
create or replace function public.stripe_montant_cycle(p_commande uuid, p_cycle integer)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.commandes;
  v_base integer;
  v_prix integer;
  v_remise integer := 0;
begin
  select * into c from public.commandes where id = p_commande;
  if c.id is null then raise exception 'commande_introuvable' using errcode = 'P0001'; end if;
  if p_cycle is null or p_cycle < 1 then return 0; end if;

  v_base := coalesce(c.prix_base_centimes, c.prix_centimes);
  v_prix := case
    when c.offre_id is not null and (c.cycles_offre is null or p_cycle <= c.cycles_offre) then c.prix_centimes
    when c.offre_id is null then c.prix_centimes
    else v_base
  end;

  if c.code_promo is not null and p_cycle <= c.cycles_remise then
    v_remise := case
      when c.code_type = 'pourcentage' then round(v_prix * c.code_valeur / 100.0)::integer
      when c.code_type = 'montant' then c.code_valeur
      else c.remise_centimes -- commande ancienne, code inconnu : la remise d'origine
    end;
  end if;

  return greatest(0, v_prix - least(v_prix, v_remise));
end;
$$;

-- ------------------------------------------------------------------
-- 4. Fonctions appelées par les fonctions Supabase (clé de service)
-- ------------------------------------------------------------------

-- Un événement Stripe n'est traité qu'une fois (Stripe peut le renvoyer).
create or replace function public.stripe_evenement_nouveau(p_id text, p_type text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.stripe_evenements (id, type) values (p_id, p_type) on conflict (id) do nothing;
  return found;
end;
$$;

-- Abonnements Stripe en cours d'un pro (hors celui de p_sauf).
create or replace function public.stripe_abonnements_actifs(p_pro uuid, p_sauf uuid default null)
returns setof public.commandes
language sql
stable
security definer
set search_path = public
as $$
  select * from public.commandes
  where pro_id = p_pro
    and stripe_abonnement is not null
    and statut = 'payee'
    and coalesce(stripe_statut, 'active') not in ('canceled', 'incomplete_expired')
    and (p_sauf is null or id <> p_sauf)
  order by payee_at desc nulls last;
$$;

-- Ce qu'il faut pour ouvrir la page de paiement d'une commande, après vérification du propriétaire.
create or replace function public.stripe_commande_a_payer(p_commande uuid, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.commandes;
  v_pro public.pros;
  a public.abonnements;
  v_email text;
  v_nom text;
  v_actif public.commandes;
  v_differe timestamptz;
begin
  select * into c from public.commandes where id = p_commande;
  select * into v_pro from public.pros where id = c.pro_id;
  if c.id is null or v_pro.user_id is distinct from p_user then
    raise exception 'commande_introuvable' using errcode = 'P0001';
  end if;
  if c.statut <> 'en_attente' then
    raise exception 'commande_deja_traitee' using errcode = 'P0001';
  end if;

  -- Même formule et même facturation déjà en cours chez Stripe : rien à payer de plus.
  select * into v_actif from public.stripe_abonnements_actifs(c.pro_id) limit 1;
  if v_actif.id is not null and v_actif.formule = c.formule and v_actif.periode = c.periode and not v_actif.stripe_arret_prevu then
    raise exception 'deja_abonne' using errcode = 'P0001';
  end if;

  -- Même formule déjà payée hors Stripe (ou abonnement Stripe qui s'arrête) : le premier prélèvement attend la fin.
  select * into a from public.abonnements where pro_id = c.pro_id;
  if a.formule = c.formule and a.jusqua > now() + interval '2 days' then
    v_differe := a.jusqua;
  end if;

  select u.email, nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
    into v_email, v_nom
    from auth.users u where u.id = p_user;

  return jsonb_build_object(
    'id', c.id,
    'pro_id', c.pro_id,
    'formule', c.formule,
    'periode', c.periode,
    'prix_base_centimes', coalesce(c.prix_base_centimes, c.prix_centimes),
    'premier_montant', public.stripe_montant_cycle(c.id, 1),
    'offre_libelle', c.offre_libelle,
    'code_promo', c.code_promo,
    'client', (select s.client from public.stripe_clients s where s.pro_id = c.pro_id),
    'session_precedente', c.stripe_session,
    'email', v_email,
    'nom', coalesce(nullif(trim(c.nom_facture), ''), v_nom, nullif(trim(coalesce(v_pro.nom, '')), '')),
    'differe_jusqua', v_differe,
    'remplace', (select jsonb_build_object('formule', v_actif.formule, 'periode', v_actif.periode) where v_actif.id is not null)
  );
end;
$$;

create or replace function public.stripe_noter_client(p_pro uuid, p_client text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.stripe_clients (pro_id, client) values (p_pro, p_client)
  on conflict (pro_id) do update set client = excluded.client;
$$;

create or replace function public.stripe_noter_session(p_commande uuid, p_session text, p_differe timestamptz)
returns void
language sql
security definer
set search_path = public
as $$
  update public.commandes
  set stripe_session = p_session, debut_differe = p_differe, fournisseur = 'stripe', maj_at = now()
  where id = p_commande;
$$;

-- Facture connue de la base (créée au besoin) : numéro de paiement et montant prévu.
create or replace function public.stripe_facture_assurer(p_commande uuid, p_facture text, p_raison text)
returns public.stripe_factures
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.stripe_factures;
  c public.commandes;
  v_cycle integer;
begin
  select * into f from public.stripe_factures where id = p_facture;
  if f.id is not null then return f; end if;

  select * into c from public.commandes where id = p_commande for update;
  if c.id is null then raise exception 'commande_introuvable' using errcode = 'P0001'; end if;

  if p_raison = 'subscription_create' then
    v_cycle := case when c.debut_differe is not null then 0 else 1 end;
  else
    select coalesce(max(cycle), 0) + 1 into v_cycle from public.stripe_factures where commande_id = p_commande;
    v_cycle := greatest(v_cycle, 1);
  end if;

  insert into public.stripe_factures (id, commande_id, cycle, montant_du)
  values (p_facture, p_commande, v_cycle, case when v_cycle = 0 then 0 else public.stripe_montant_cycle(p_commande, v_cycle) end)
  on conflict (commande_id, cycle) do nothing
  returning * into f;

  -- Même numéro déjà pris par une autre facture (événements en désordre) : on prend le suivant.
  if f.id is null then
    select coalesce(max(cycle), 0) + 1 into v_cycle from public.stripe_factures where commande_id = p_commande;
    insert into public.stripe_factures (id, commande_id, cycle, montant_du)
    values (p_facture, p_commande, v_cycle, public.stripe_montant_cycle(p_commande, v_cycle))
    returning * into f;
  end if;
  return f;
end;
$$;

-- invoice.created : combien retirer du prix habituel sur cette facture.
create or replace function public.stripe_facture_creee(p_commande uuid, p_facture text, p_raison text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.stripe_factures := public.stripe_facture_assurer(p_commande, p_facture, p_raison);
  c public.commandes;
  v_base integer;
begin
  select * into c from public.commandes where id = p_commande;
  v_base := coalesce(c.prix_base_centimes, c.prix_centimes);
  return jsonb_build_object(
    'cycle', f.cycle,
    'montant_du', f.montant_du,
    'prix_base_centimes', v_base,
    'remise', case when f.cycle = 0 then 0 else greatest(0, v_base - f.montant_du) end,
    'libelle', coalesce(nullif(c.offre_libelle, ''), case when c.code_promo is not null then 'Code ' || c.code_promo end, 'Remise')
  );
end;
$$;

-- checkout.session.completed : la commande est réglée (ou la carte enregistrée, pour un début différé).
create or replace function public.stripe_session_terminee(p_commande uuid, p_session text, p_client text, p_abonnement text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.commandes;
begin
  select * into c from public.commandes where id = p_commande for update;
  if c.id is null then raise exception 'commande_introuvable' using errcode = 'P0001'; end if;

  update public.commandes
  set stripe_session = coalesce(p_session, stripe_session),
      stripe_client = coalesce(p_client, stripe_client),
      stripe_abonnement = coalesce(stripe_abonnement, p_abonnement),
      stripe_statut = coalesce(stripe_statut, 'active'),
      fournisseur = 'stripe',
      reference_externe = coalesce(reference_externe, p_abonnement),
      statut = case when statut in ('en_attente', 'annulee') then 'payee' else statut end,
      payee_at = coalesce(payee_at, now()),
      maj_at = now()
  where id = p_commande;

  if p_client is not null then
    perform public.stripe_noter_client(c.pro_id, p_client);
  end if;

  -- Les autres abonnements Stripe du pro (changement de formule ou de facturation) sont à arrêter :
  -- tout de suite (temps non utilisé déduit des prochains prélèvements), ou à la fin de leur période
  -- quand le nouvel abonnement attend justement cette date (début différé).
  return jsonb_build_object(
    'remplaces', coalesce((select jsonb_agg(a.stripe_abonnement) from public.stripe_abonnements_actifs(c.pro_id, c.id) a), '[]'::jsonb),
    'differe', c.debut_differe is not null
  );
end;
$$;

-- invoice.paid : paiement reçu, la formule court jusqu'à la fin de la période payée.
create or replace function public.stripe_facture_payee(
  p_commande uuid, p_facture text, p_raison text, p_montant integer,
  p_debut timestamptz, p_fin timestamptz, p_url text, p_pdf text,
  p_abonnement text, p_client text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.stripe_factures := public.stripe_facture_assurer(p_commande, p_facture, p_raison);
  c public.commandes;
  a public.abonnements;
  v_jusqua timestamptz;
begin
  update public.stripe_factures
  set statut = 'payee', montant_paye = p_montant, debut = p_debut, fin = p_fin, url = p_url, pdf = p_pdf, maj_at = now()
  where id = f.id;

  update public.commandes
  set statut = case when statut in ('en_attente', 'annulee') then 'payee' else statut end,
      payee_at = coalesce(payee_at, now()),
      fournisseur = 'stripe',
      stripe_abonnement = coalesce(stripe_abonnement, p_abonnement),
      stripe_client = coalesce(stripe_client, p_client),
      stripe_statut = case when stripe_statut is null or stripe_statut in ('incomplete', 'past_due', 'unpaid') then 'active' else stripe_statut end,
      reference_externe = coalesce(reference_externe, p_abonnement),
      maj_at = now()
  where id = p_commande
  returning * into c;
  if c.id is null then raise exception 'commande_introuvable' using errcode = 'P0001'; end if;

  if p_client is not null then
    perform public.stripe_noter_client(c.pro_id, p_client);
  end if;

  select * into a from public.abonnements where pro_id = c.pro_id for update;
  v_jusqua := case
    when a.formule = c.formule and a.jusqua is not null then greatest(a.jusqua, p_fin)
    else p_fin
  end;
  insert into public.abonnements (pro_id, formule, jusqua, maj_at) values (c.pro_id, c.formule, v_jusqua, now())
  on conflict (pro_id) do update set formule = excluded.formule, jusqua = excluded.jusqua, maj_at = now();

  update public.demandes_formule set traitee = true where pro_id = c.pro_id and not traitee and formule = c.formule;

  return jsonb_build_object('cycle', f.cycle, 'jusqua', v_jusqua);
end;
$$;

-- invoice.payment_failed
create or replace function public.stripe_facture_echouee(p_commande uuid, p_facture text, p_raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.stripe_factures := public.stripe_facture_assurer(p_commande, p_facture, p_raison);
begin
  update public.stripe_factures set statut = 'echouee', maj_at = now() where id = f.id and statut <> 'payee';
end;
$$;

-- customer.subscription.updated / deleted
create or replace function public.stripe_abonnement_maj(p_abonnement text, p_statut text, p_arret_prevu boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.commandes
  set stripe_statut = p_statut, stripe_arret_prevu = coalesce(p_arret_prevu, false), maj_at = now()
  where stripe_abonnement = p_abonnement;
$$;

-- Commande liée à un abonnement Stripe (quand les métadonnées manquent).
create or replace function public.stripe_commande_de_abonnement(p_abonnement text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.commandes where stripe_abonnement = p_abonnement;
$$;

-- Client Stripe d'un utilisateur, pour ouvrir l'espace de gestion de Stripe.
create or replace function public.stripe_client_de(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select s.client from public.stripe_clients s join public.pros p on p.id = s.pro_id where p.user_id = p_user limit 1;
$$;

-- ------------------------------------------------------------------
-- 5. Côté pro
-- ------------------------------------------------------------------

-- État d'une commande, pour la page de retour après le paiement.
create or replace function public.etat_commande(p_commande uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'statut', c.statut,
    'formule', c.formule,
    'periode', c.periode,
    'active', public.formule_active(c.pro_id) = c.formule and c.statut = 'payee',
    'jusqua', (select a.jusqua from public.abonnements a where a.pro_id = c.pro_id),
    'debut_differe', c.debut_differe
  )
  from public.commandes c
  where c.id = p_commande and c.pro_id = (select p.id from public.pros p where p.user_id = auth.uid() limit 1);
$$;

-- Abonnement Stripe en cours : prochain prélèvement, arrêt prévu, accès à l'espace de gestion.
create or replace function public.mon_abonnement_stripe()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- Pas de raise pour un client : il n'a simplement pas d'abonnement pro.
  v_pro uuid := (select p.id from public.pros p where p.user_id = auth.uid() limit 1);
  c public.commandes;
  v_prochain integer;
begin
  if v_pro is null then return null; end if;
  select * into c from public.stripe_abonnements_actifs(v_pro) limit 1;
  if c.id is null then
    return jsonb_build_object('actif', false, 'gerable', exists (select 1 from public.stripe_clients where pro_id = v_pro));
  end if;
  select coalesce(max(cycle), 0) + 1 into v_prochain from public.stripe_factures where commande_id = c.id;
  return jsonb_build_object(
    'actif', true,
    'gerable', true,
    'formule', c.formule,
    'periode', c.periode,
    'statut', coalesce(c.stripe_statut, 'active'),
    'arret_prevu', c.stripe_arret_prevu,
    'echeance', (select a.jusqua from public.abonnements a where a.pro_id = v_pro),
    'prochain_montant', case when c.stripe_arret_prevu then null else public.stripe_montant_cycle(c.id, greatest(v_prochain, 1)) end,
    'paiement_en_echec', exists (
      select 1 from public.stripe_factures f where f.commande_id = c.id and f.statut = 'echouee'
        and not exists (select 1 from public.stripe_factures g where g.commande_id = c.id and g.cycle = f.cycle and g.statut = 'payee')
    )
  );
end;
$$;

-- ------------------------------------------------------------------
-- 6. creer_commande : toutes les commandes passent par Stripe, même à 0 € aujourd'hui
--    (la carte est enregistrée pour les paiements suivants). Une commande reste « en_attente »
--    jusqu'au retour de Stripe ; l'équipe peut toujours l'activer à la main (activer_commande).
-- ------------------------------------------------------------------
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
    left(btrim(coalesce(p_nom_facture, '')), 120), 'stripe')
  returning id into v_id;

  select * into c from public.commandes where id = v_id;
  return public.commande_json(c);
end;
$$;

-- ------------------------------------------------------------------
-- Droits
-- ------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.stripe_montant_cycle(uuid, integer)',
    'public.stripe_evenement_nouveau(text, text)',
    'public.stripe_abonnements_actifs(uuid, uuid)',
    'public.stripe_commande_a_payer(uuid, uuid)',
    'public.stripe_noter_client(uuid, text)',
    'public.stripe_noter_session(uuid, text, timestamptz)',
    'public.stripe_facture_assurer(uuid, text, text)',
    'public.stripe_facture_creee(uuid, text, text)',
    'public.stripe_session_terminee(uuid, text, text, text)',
    'public.stripe_facture_payee(uuid, text, text, integer, timestamptz, timestamptz, text, text, text, text)',
    'public.stripe_facture_echouee(uuid, text, text)',
    'public.stripe_abonnement_maj(text, text, boolean)',
    'public.stripe_commande_de_abonnement(text)',
    'public.stripe_client_de(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;

  foreach f in array array['public.etat_commande(uuid)', 'public.mon_abonnement_stripe()', 'public.creer_commande(text, text, text, text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
