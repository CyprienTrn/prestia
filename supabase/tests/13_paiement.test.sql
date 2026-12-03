-- Paiement de l'abonnement : tarifs, codes promo, commandes, activation de la formule.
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
  ('CADEAU', 'Offert', 'pourcentage', 100, 1, now() + interval '30 days'),
  ('MOINS5', 'Cinq euros', 'montant', 500, 1, now() + interval '30 days'),
  ('GROS', 'Trop gros', 'montant', 999999, 1, now() + interval '30 days');
insert into codes_promo (code, type, valeur, fin, debut) values ('BIENTOT', 'pourcentage', 10, now() + interval '60 days', now() + interval '10 days');
insert into codes_promo (code, type, valeur, fin, debut) values ('FINI', 'pourcentage', 10, now() - interval '1 day', now() - interval '20 days');
insert into codes_promo (code, type, valeur, fin, formules) values ('SIGNA', 'pourcentage', 20, now() + interval '30 days', array['signature']);
insert into codes_promo (code, type, valeur, fin, periodes) values ('ANNEE', 'pourcentage', 20, now() + interval '30 days', array['annuel']);
insert into codes_promo (code, type, valeur, fin, utilisations_max) values ('UNSEUL', 'pourcentage', 20, now() + interval '30 days', 1);
insert into codes_promo (code, type, valeur, fin, premiere_souscription) values ('BIENVENUE', 'pourcentage', 30, now() + interval '30 days', true);
insert into codes_promo (code, type, valeur, fin, actif) values ('ARRETE', 'pourcentage', 30, now() + interval '30 days', false);

-- ------------------------------------------------------------------
-- Règles des codes
-- ------------------------------------------------------------------
select throws_ok($$ insert into codes_promo (code, type, valeur, fin) values ('minuscule', 'pourcentage', 10, now() + interval '1 day') $$,
  '23514', null, 'code en majuscules uniquement');
select throws_ok($$ insert into codes_promo (code, type, valeur, fin) values ('TROP', 'pourcentage', 120, now() + interval '1 day') $$,
  '23514', null, 'pas plus de 100 %');
select throws_ok($$ insert into codes_promo (code, type, valeur, fin, debut) values ('ENVERS', 'pourcentage', 10, now(), now() + interval '1 day') $$,
  '23514', null, 'la fin vient après le début');
select throws_ok($$ insert into codes_promo (code, type, valeur) values ('SANSFIN', 'pourcentage', 10) $$,
  '23502', null, 'durée limitée : une date de fin est obligatoire');

select is(tarif_centimes('signature', 'annuel'), 29000, 'tarifs tenus par la base');

-- ------------------------------------------------------------------
-- Aperçu
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp'));
select is(apercu_commande('signature', 'mensuel') - 'code', '{"formule": "signature", "periode": "mensuel", "prix_base_centimes": 2900, "offre": null, "prix_centimes": 2900, "remise_centimes": 0, "total_centimes": 2900}'::jsonb,
  'aperçu sans code');
select is((apercu_commande('signature', 'mensuel', ' moitie ') ->> 'total_centimes')::int, 1450, 'code saisi en minuscules avec espaces : reconnu, −50 %');
select is(apercu_commande('signature', 'mensuel', 'MOITIE') #>> '{code,cycles}', '3', 'le nombre de paiements remisés est renvoyé');
select is((apercu_commande('essentiel', 'mensuel', 'MOINS5') ->> 'total_centimes')::int, 1400, 'remise en euros');
select is((apercu_commande('essentiel', 'mensuel', 'GROS') ->> 'total_centimes')::int, 0, 'une remise ne descend jamais sous 0 €');

select is(apercu_commande('signature', 'mensuel', 'NIMPORTE') #>> '{code,motif}', 'inconnu', 'code inconnu');
select is(apercu_commande('signature', 'mensuel', 'ARRETE') #>> '{code,motif}', 'inconnu', 'code désactivé : comme inconnu');
select is(apercu_commande('signature', 'mensuel', 'BIENTOT') #>> '{code,motif}', 'pas_encore', 'code pas encore valable');
select is(apercu_commande('signature', 'mensuel', 'FINI') #>> '{code,motif}', 'expire', 'code expiré');
select is(apercu_commande('essentiel', 'mensuel', 'SIGNA') #>> '{code,motif}', 'formule', 'code réservé à une autre formule');
select is(apercu_commande('signature', 'mensuel', 'ANNEE') #>> '{code,motif}', 'periode', 'code réservé à la facturation annuelle');
select is((apercu_commande('signature', 'mensuel', 'FINI') ->> 'total_centimes')::int, 2900, 'code refusé : prix plein');

select throws_ok($$ select apercu_commande('premium', 'mensuel') $$, 'P0001', 'choix_invalide', 'formule inconnue refusée');

-- ------------------------------------------------------------------
-- Commande payante : en attente, rien n'est activé
-- ------------------------------------------------------------------
select is(creer_commande('signature', 'annuel', 'moitie', ' Atelier Cyp SARL ') ->> 'statut', 'en_attente', 'commande enregistrée, en attente de paiement');
select tests.admin();
select is((select (prix_centimes, remise_centimes, total_centimes, cycles_remise, code_promo, nom_facture, fournisseur)::text
           from commandes where pro_id = pg_temp.id('pro_cyp') and statut = 'en_attente'),
  '(29000,14500,14500,3,MOITIE,"Atelier Cyp SARL",stripe)', 'prix, remise et code calculés par la base');
select is(formule_active(pg_temp.id('pro_cyp')), 'essentiel', 'pas encore de Signature tant que ce n''est pas payé');

select tests.connecter(pg_temp.id('cyp'));
select is(ma_formule() #>> '{commande,total_centimes}', '14500', 'la commande en attente apparaît avec la formule');
select throws_ok($$ select creer_commande('signature', 'annuel', 'FINI') $$, 'P0001', 'code_expire', 'commande avec un code refusé : refusée');

-- Nouvelle commande : remplace l'ancienne.
select lives_ok($$ select creer_commande('signature', 'mensuel') $$, 'nouvelle commande');
select tests.admin();
select is((select count(*) from commandes where pro_id = pg_temp.id('pro_cyp') and statut = 'en_attente'), 1::bigint, 'une seule commande en attente');
select is((select statut from commandes where pro_id = pg_temp.id('pro_cyp') and periode = 'annuel'), 'annulee', 'l''ancienne est annulée');

-- ------------------------------------------------------------------
-- Activation (paiement reçu)
-- ------------------------------------------------------------------
select id as commande from commandes where pro_id = pg_temp.id('pro_cyp') and statut = 'en_attente' \gset
select activer_commande(:'commande', 'pi_test', 'stripe');
select is((select statut || ' · ' || fournisseur || ' · ' || reference_externe from commandes where id = :'commande'), 'payee · stripe · pi_test',
  'commande payée, avec la référence du paiement');
select is(formule_active(pg_temp.id('pro_cyp')), 'signature', 'Signature est active');
select is((select jusqua from abonnements where pro_id = pg_temp.id('pro_cyp')), now() + interval '1 month', 'pour un mois');
select is((activer_commande(:'commande') ->> 'statut'), 'payee', 'activer deux fois ne prolonge pas deux fois');
select is((select jusqua from abonnements where pro_id = pg_temp.id('pro_cyp')), now() + interval '1 month', 'toujours un mois');

-- Prolongation : s'ajoute à la fin de la période en cours.
select tests.connecter(pg_temp.id('cyp'));
select creer_commande('signature', 'annuel');
select tests.admin();
select id as prolongation from commandes where pro_id = pg_temp.id('pro_cyp') and statut = 'en_attente' \gset
select activer_commande(:'prolongation');
select is((select jusqua from abonnements where pro_id = pg_temp.id('pro_cyp')), now() + interval '1 month' + interval '1 year',
  'une année ajoutée à la fin du mois déjà payé');

-- ------------------------------------------------------------------
-- Codes déjà utilisés, première souscription, plafond
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp'));
select is(apercu_commande('signature', 'annuel', 'BIENVENUE') #>> '{code,motif}', 'premiere_souscription', 'Cyp a déjà payé : pas de code de bienvenue');
select tests.connecter(pg_temp.id('zoe'));
select is(apercu_commande('signature', 'annuel', 'BIENVENUE') #>> '{code,valide}', 'true', 'Zoé n''a jamais payé : code de bienvenue accepté');

-- Plafond : la commande en attente de Zoé réserve l'unique utilisation.
select creer_commande('essentiel', 'mensuel', 'UNSEUL');
select tests.connecter(pg_temp.id('cyp'));
select is(apercu_commande('essentiel', 'mensuel', 'UNSEUL') #>> '{code,motif}', 'epuise', 'code à usage unique déjà pris');
select tests.connecter(pg_temp.id('zoe'));
select is(apercu_commande('essentiel', 'mensuel', 'UNSEUL') #>> '{code,valide}', 'true', 'mais toujours valable pour celle qui l''a réservé');

-- ------------------------------------------------------------------
-- Commande gratuite (code à 100 %) : elle passe aussi par Stripe, qui enregistre la carte
-- pour les paiements suivants. Le code compte comme utilisé une fois la commande réglée.
-- ------------------------------------------------------------------
select is(creer_commande('signature', 'mensuel', 'CADEAU') ->> 'statut', 'en_attente', 'total à 0 € : la commande attend Stripe, comme les autres');
select tests.admin();
select is((select fournisseur from commandes where pro_id = pg_temp.id('pro_zoe') and code_promo = 'CADEAU'), 'stripe', 'réglée par Stripe');
select is((select statut from commandes where pro_id = pg_temp.id('pro_zoe') and code_promo = 'UNSEUL'), 'annulee', 'la commande en attente précédente est annulée');
select stripe_session_terminee((select id from commandes where code_promo = 'CADEAU'), 'cs_test_cadeau', 'cus_test_zoe', 'sub_test_zoe');
select stripe_facture_payee((select id from commandes where code_promo = 'CADEAU'), 'in_test_cadeau', 'subscription_create', 0,
  now(), now() + interval '1 month', null, null, 'sub_test_zoe', 'cus_test_zoe');
select is(formule_active(pg_temp.id('pro_zoe')), 'signature', 'premier mois à 0 € réglé : Zoé est en Signature');
select tests.connecter(pg_temp.id('zoe'));
select is(apercu_commande('signature', 'mensuel', 'CADEAU') #>> '{code,motif}', 'deja_utilise', 'un code ne sert qu''une fois par pro');

-- ------------------------------------------------------------------
-- Annulation par le pro
-- ------------------------------------------------------------------
select creer_commande('signature', 'annuel') ->> 'id' as a_annuler \gset
select lives_ok(format($$ select annuler_commande(%L) $$, :'a_annuler'), 'le pro annule sa commande en attente');
select is(ma_formule() -> 'commande', 'null'::jsonb, 'plus de commande en attente');
select tests.connecter(pg_temp.id('cyp'));
select throws_ok(format($$ select annuler_commande(%L) $$, :'commande'), 'P0001', 'commande_introuvable', 'pas la commande d''un autre, ni une commande payée');

-- ------------------------------------------------------------------
-- Sécurité
-- ------------------------------------------------------------------
select throws_ok($$ select * from codes_promo $$, '42501', null, 'les codes ne sont pas lisibles par les comptes');
select throws_ok($$ select activer_commande(gen_random_uuid()) $$, '42501', null, 'un pro ne peut pas activer lui-même une commande');
select throws_ok($$ insert into commandes (pro_id, formule, periode, prix_centimes, total_centimes) values (pg_temp.id('pro_cyp'), 'signature', 'mensuel', 1, 1) $$,
  '42501', null, 'ni écrire une commande à son prix');
select is((select count(*) from commandes), (select count(*) from commandes where pro_id = pg_temp.id('pro_cyp')), 'un pro ne voit que ses commandes');

select tests.connecter(pg_temp.id('lea'));
select throws_ok($$ select apercu_commande('signature', 'mensuel') $$, 'P0001', 'pro_introuvable', 'un client ne commande pas d''abonnement');

select tests.anonyme();
select throws_ok($$ select creer_commande('signature', 'mensuel') $$, '42501', null, 'un visiteur non plus');

-- Essais de codes en rafale : freinés.
select tests.admin();
insert into codes_promo_essais (pro_id) select pg_temp.id('pro_zoe') from generate_series(1, 20);
select tests.connecter(pg_temp.id('zoe'));
select is((apercu_commande('signature', 'mensuel') ->> 'total_centimes')::int, 2900, 'sans code, l''aperçu reste possible');
select throws_ok($$ select apercu_commande('signature', 'mensuel', 'ESSAI99') $$, 'P0001', 'trop_essais', 'au-delà de 20 essais par heure : refusé');

select tests.admin();
select * from finish();
rollback;
