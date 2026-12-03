-- Paiement par Stripe : échéancier, commande à payer, factures, abonnement, droits.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

insert into t values
  ('cyp', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('zoe', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio')),
  ('lea', tests.creer_compte('lea@client.test', 'client', 'Léa Martin'));
insert into t values
  ('pro_cyp', tests.creer_pro(pg_temp.id('cyp'), 'atelier-cyp', 'Atelier Cyp')),
  ('pro_zoe', tests.creer_pro(pg_temp.id('zoe'), 'studio-zoe', 'Studio Zoé'));

insert into codes_promo (code, libelle, type, valeur, cycles, fin) values
  ('MOITIE', 'Moitié prix', 'pourcentage', 50, 3, now() + interval '30 days'),
  ('MOINS5', 'Cinq euros', 'montant', 500, 2, now() + interval '30 days'),
  ('CADEAU', 'Offert', 'pourcentage', 100, 1, now() + interval '30 days');

-- Commandes écrites directement : seul l'échéancier compte ici.
create or replace function pg_temp.nouvelle(p_cle text, p_pro text, p_base int, p_prix int, p_offre boolean, p_cycles_offre int, p_code text, p_cycles_code int)
returns uuid
language plpgsql
as $$
declare
  v uuid;
begin
  insert into commandes (pro_id, formule, periode, prix_base_centimes, prix_centimes, offre_id, offre_libelle, cycles_offre,
                         code_promo, remise_centimes, total_centimes, cycles_remise, statut)
  values (pg_temp.id(p_pro), 'signature', 'mensuel', p_base, p_prix,
          case when p_offre then gen_random_uuid() end, case when p_offre then 'Offre de lancement' end, p_cycles_offre,
          p_code, 0, p_prix, coalesce(p_cycles_code, 0), 'annulee')
  returning id into v;
  insert into t values (p_cle, v);
  return v;
end;
$$;

select tests.admin();
alter table commandes drop constraint if exists commandes_offre_id_fkey;
select pg_temp.nouvelle('sans', 'pro_cyp', 2900, 2900, false, null, null, null);
select pg_temp.nouvelle('offre_code', 'pro_cyp', 2900, 1900, true, 3, 'MOITIE', 3);
select pg_temp.nouvelle('offre1_code3', 'pro_cyp', 2900, 1900, true, 1, 'MOITIE', 3);
select pg_temp.nouvelle('montant', 'pro_cyp', 2900, 2900, false, null, 'MOINS5', 2);
select pg_temp.nouvelle('offre_toujours', 'pro_cyp', 2900, 1900, true, null, null, null);
select pg_temp.nouvelle('cadeau', 'pro_cyp', 2900, 2900, false, null, 'CADEAU', 1);

-- ------------------------------------------------------------------
-- Le code est figé à la commande
-- ------------------------------------------------------------------
select is((select code_type || ' ' || code_valeur from commandes where id = pg_temp.id('offre_code')), 'pourcentage 50', 'type et valeur du code recopiés');
update codes_promo set valeur = 10 where code = 'MOITIE';
select is((select code_valeur from commandes where id = pg_temp.id('offre_code')), 50, 'modifier le code ensuite ne change pas les commandes passées');

-- ------------------------------------------------------------------
-- Échéancier : même règle que l'affichage
-- ------------------------------------------------------------------
create or replace function pg_temp.echeancier(p_cle text, n int) returns int[] language sql as $$
  select array_agg(stripe_montant_cycle(pg_temp.id(p_cle), i) order by i) from generate_series(1, n) i
$$;
select is(pg_temp.echeancier('sans', 3), array[2900, 2900, 2900], 'sans remise : le prix habituel');
select is(pg_temp.echeancier('offre_code', 4), array[950, 950, 950, 2900], 'offre 3 mois et −50 % 3 mois');
select is(pg_temp.echeancier('offre1_code3', 4), array[950, 1450, 1450, 2900], 'l''offre s''arrête avant le code : −50 % sur le prix habituel');
select is(pg_temp.echeancier('montant', 3), array[2400, 2400, 2900], 'remise en euros pendant 2 paiements');
select is(pg_temp.echeancier('offre_toujours', 3), array[1900, 1900, 1900], 'offre sans limite de durée');
select is(pg_temp.echeancier('cadeau', 2), array[0, 2900], 'code à 100 % : premier mois offert, puis le prix habituel');
select is(stripe_montant_cycle(pg_temp.id('sans'), 0), 0, 'paiement 0 (attente) : rien');

-- ------------------------------------------------------------------
-- Commande à payer
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp'));
select creer_commande('signature', 'mensuel', 'MOINS5', 'Atelier Cyp SARL') ->> 'id' as commande \gset
select tests.admin();
select is((select fournisseur from commandes where id = :'commande'), 'stripe', 'commande réglée par Stripe');
select is(stripe_commande_a_payer(:'commande', pg_temp.id('cyp')) - 'id' - 'pro_id',
  jsonb_build_object('formule', 'signature', 'periode', 'mensuel', 'prix_base_centimes', 2900, 'premier_montant', 2400,
    'offre_libelle', null, 'code_promo', 'MOINS5', 'client', null, 'session_precedente', null, 'email', 'cyp@atelier.test',
    'nom', 'Atelier Cyp SARL', 'differe_jusqua', null, 'remplace', null),
  'tout ce qu''il faut pour ouvrir la page de paiement');
select throws_ok(format('select stripe_commande_a_payer(%L, %L)', :'commande', pg_temp.id('zoe')), 'P0001', 'commande_introuvable', 'pas la commande d''un autre');

select stripe_noter_client(pg_temp.id('pro_cyp'), 'cus_cyp');
select stripe_noter_session(:'commande', 'cs_1', null);
select is(stripe_commande_a_payer(:'commande', pg_temp.id('cyp')) ->> 'client', 'cus_cyp', 'client Stripe réutilisé');
select is(stripe_commande_a_payer(:'commande', pg_temp.id('cyp')) ->> 'session_precedente', 'cs_1', 'session précédente connue (pour la fermer)');

select ok(stripe_evenement_nouveau('evt_1', 'checkout.session.completed'), 'premier passage d''un événement');
select ok(not stripe_evenement_nouveau('evt_1', 'checkout.session.completed'), 'un événement renvoyé par Stripe est ignoré');

-- ------------------------------------------------------------------
-- Paiement : factures dans l'ordre ou dans le désordre
-- ------------------------------------------------------------------
-- Stripe peut annoncer la facture payée avant la fin de la session.
select is(stripe_facture_payee(:'commande', 'in_1', 'subscription_create', 2400, now(), now() + interval '1 month', 'https://f/1', 'https://f/1.pdf', 'sub_cyp', 'cus_cyp') ->> 'cycle', '1',
  'premier paiement : n° 1');
select is((select statut from commandes where id = :'commande'), 'payee', 'commande réglée');
select is(formule_active(pg_temp.id('pro_cyp')), 'signature', 'Cyp est en Signature');
select is((select jusqua from abonnements where pro_id = pg_temp.id('pro_cyp')), now() + interval '1 month', 'jusqu''à la fin de la période payée');
select is(stripe_session_terminee(:'commande', 'cs_1', 'cus_cyp', 'sub_cyp'), '{"remplaces": [], "differe": false}'::jsonb, 'fin de session ensuite : rien à arrêter');
select is(stripe_commande_de_abonnement('sub_cyp'), :'commande'::uuid, 'abonnement Stripe relié à la commande');
select is(stripe_facture_creee(:'commande', 'in_1', 'subscription_create') ->> 'cycle', '1', 'la même facture garde son numéro');

-- Renouvellement : remise du code (2e paiement), puis prix habituel.
select is(stripe_facture_creee(:'commande', 'in_2', 'subscription_cycle'),
  '{"cycle": 2, "montant_du": 2400, "prix_base_centimes": 2900, "remise": 500, "libelle": "Code MOINS5"}'::jsonb, '2e paiement : 5 € retirés');
select is(stripe_facture_creee(:'commande', 'in_2', 'subscription_cycle') ->> 'cycle', '2', 'idempotent');
select stripe_facture_payee(:'commande', 'in_2', 'subscription_cycle', 2400, now() + interval '1 month', now() + interval '2 months', null, null, 'sub_cyp', 'cus_cyp');
select is((select jusqua from abonnements where pro_id = pg_temp.id('pro_cyp')), now() + interval '2 months', 'la formule court un mois de plus');
select is(stripe_facture_creee(:'commande', 'in_3', 'subscription_cycle') ->> 'remise', '0', '3e paiement : prix habituel');

-- Échec de paiement, puis réussite.
select stripe_facture_echouee(:'commande', 'in_3', 'subscription_cycle');
select tests.connecter(pg_temp.id('cyp'));
select is(mon_abonnement_stripe() ->> 'paiement_en_echec', 'true', 'le pro voit l''échec');
select tests.admin();
select stripe_facture_payee(:'commande', 'in_3', 'subscription_cycle', 2900, now() + interval '2 months', now() + interval '3 months', null, null, 'sub_cyp', 'cus_cyp');
select tests.connecter(pg_temp.id('cyp'));
select is(mon_abonnement_stripe() - 'echeance',
  '{"actif": true, "gerable": true, "formule": "signature", "periode": "mensuel", "statut": "active", "arret_prevu": false, "prochain_montant": 2900, "paiement_en_echec": false}'::jsonb,
  'abonnement en cours : prochain prélèvement au prix habituel');

-- Arrêt demandé dans l'espace Stripe.
select tests.admin();
select stripe_abonnement_maj('sub_cyp', 'active', true);
select tests.connecter(pg_temp.id('cyp'));
select is(mon_abonnement_stripe() -> 'prochain_montant', 'null'::jsonb, 'arrêt prévu : plus de prochain prélèvement');
select is(mon_abonnement_stripe() ->> 'arret_prevu', 'true', 'arrêt prévu affiché');

-- ------------------------------------------------------------------
-- Changer de formule ou de facturation
-- ------------------------------------------------------------------
select tests.admin();
select stripe_abonnement_maj('sub_cyp', 'active', false);
select tests.connecter(pg_temp.id('cyp'));
select creer_commande('signature', 'mensuel') ->> 'id' as doublon \gset
select tests.admin();
select throws_ok(format('select stripe_commande_a_payer(%L, %L)', :'doublon', pg_temp.id('cyp')), 'P0001', 'deja_abonne',
  'même formule et même facturation déjà en cours : rien à payer');

select tests.connecter(pg_temp.id('cyp'));
select creer_commande('signature', 'annuel') ->> 'id' as annuel \gset
select tests.admin();
select is(stripe_commande_a_payer(:'annuel', pg_temp.id('cyp')) -> 'remplace', '{"formule": "signature", "periode": "mensuel"}'::jsonb,
  'passage à l''année : l''abonnement au mois sera remplacé');
select ok((stripe_commande_a_payer(:'annuel', pg_temp.id('cyp')) ->> 'differe_jusqua') is not null,
  'Signature déjà payée : le premier prélèvement annuel attend la fin du mois payé');
select stripe_noter_session(:'annuel', 'cs_2', (select jusqua from abonnements where pro_id = pg_temp.id('pro_cyp')));
select is(stripe_session_terminee(:'annuel', 'cs_2', 'cus_cyp', 'sub_cyp_an'), '{"remplaces": ["sub_cyp"], "differe": true}'::jsonb,
  'l''ancien abonnement est à arrêter, à la fin de la période déjà payée');
select is(stripe_facture_creee(:'annuel', 'in_an_0', 'subscription_create'),
  '{"cycle": 0, "montant_du": 0, "prix_base_centimes": 29000, "remise": 0, "libelle": "Remise"}'::jsonb, 'facture d''attente à 0 € : n° 0');
select is(stripe_facture_creee(:'annuel', 'in_an_1', 'subscription_cycle') ->> 'cycle', '1', 'le premier vrai prélèvement est le n° 1');
select stripe_abonnement_maj('sub_cyp', 'canceled', false);
select tests.connecter(pg_temp.id('cyp'));
select is(mon_abonnement_stripe() ->> 'periode', 'annuel', 'seul l''abonnement à l''année reste en cours');

-- ------------------------------------------------------------------
-- Côté pro : état d'une commande
-- ------------------------------------------------------------------
select is(etat_commande(:'commande') ->> 'statut', 'payee', 'le pro suit sa commande');
select tests.connecter(pg_temp.id('zoe'));
select is(etat_commande(:'commande'), null, 'pas celle d''un autre');
select is(mon_abonnement_stripe(), '{"actif": false, "gerable": false}'::jsonb, 'Zoé n''a pas d''abonnement Stripe');

-- ------------------------------------------------------------------
-- Droits
-- ------------------------------------------------------------------
select throws_ok($$ select * from stripe_factures $$, '42501', null, 'factures illisibles depuis l''application');
select throws_ok($$ select * from stripe_clients $$, '42501', null, 'clients Stripe illisibles');
select throws_ok(format('select stripe_facture_payee(%L, %L, %L, 0, now(), now() + interval ''10 years'', null, null, null, null)', :'commande', 'in_x', 'subscription_cycle'),
  '42501', null, 'un pro ne peut pas se déclarer payé');
select throws_ok($$ select stripe_montant_cycle(gen_random_uuid(), 1) $$, '42501', null, 'ni lire l''échéancier interne');
select throws_ok($$ select stripe_client_de(auth.uid()) $$, '42501', null, 'ni son identifiant client Stripe');

select tests.connecter(pg_temp.id('lea'));
select is(mon_abonnement_stripe(), null, 'un client n''a pas d''abonnement pro');

select tests.anonyme();
select throws_ok($$ select mon_abonnement_stripe() $$, '42501', null, 'un visiteur ne lit rien');

select tests.admin();
select * from finish();
rollback;
