-- Offres de prix sur les abonnements : prix barrés datés, calculés par la base.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

insert into t values ('cyp', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand'));
insert into t values ('pro', tests.creer_pro(pg_temp.id('cyp'), 'atelier-cyp', 'Atelier Cyp'));

-- ------------------------------------------------------------------
-- Règles
-- ------------------------------------------------------------------
select throws_ok($$ insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin) values ('signature', 'mensuel', 2900, 'Pareil', now() + interval '1 day') $$,
  '23514', null, 'le prix de l''offre est inférieur au prix de base');
select throws_ok($$ insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin) values ('signature', 'mensuel', 0, 'Gratuit', now() + interval '1 day') $$,
  '23514', null, 'une offre n''est jamais gratuite (les codes à 100 % servent à ça)');
select throws_ok($$ insert into offres_abonnement (formule, periode, prix_centimes, libelle) values ('signature', 'mensuel', 1900, 'Sans fin') $$,
  '23502', null, 'durée limitée : une date de fin est obligatoire');
select throws_ok($$ insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin) values ('signature', 'mensuel', 1900, '', now() + interval '1 day') $$,
  '23514', null, 'une offre a un libellé');

-- ------------------------------------------------------------------
-- Prix du moment
-- ------------------------------------------------------------------
select is(prix_du_moment('signature', 'mensuel') ->> 'prix_centimes', '2900', 'sans offre : prix de base');
select is(prix_du_moment('signature', 'mensuel') -> 'offre', 'null'::jsonb, 'et aucune offre');

insert into offres_abonnement (formule, periode, prix_centimes, libelle, cycles, fin)
values ('signature', 'mensuel', 1900, 'Offre de lancement', 3, now() + interval '20 days');
insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin) values ('signature', 'mensuel', 2400, 'Moins intéressante', now() + interval '40 days');
insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin, debut) values ('signature', 'mensuel', 900, 'Pas commencée', now() + interval '40 days', now() + interval '10 days');
insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin, debut) values ('signature', 'mensuel', 900, 'Finie', now() - interval '1 day', now() - interval '10 days');
insert into offres_abonnement (formule, periode, prix_centimes, libelle, fin, actif) values ('signature', 'mensuel', 900, 'Coupée', now() + interval '10 days', false);

select is(prix_du_moment('signature', 'mensuel') - 'offre', '{"formule": "signature", "periode": "mensuel", "prix_base_centimes": 2900, "prix_centimes": 1900}'::jsonb,
  'plusieurs offres en cours : la moins chère ; ni future, ni finie, ni coupée');
select is(prix_du_moment('signature', 'mensuel') #>> '{offre,libelle}', 'Offre de lancement', 'avec son libellé');
select is(prix_du_moment('signature', 'mensuel') #>> '{offre,cycles}', '3', 'et son nombre de paiements');
select is(prix_du_moment('signature', 'annuel') ->> 'prix_centimes', '29000', 'l''offre ne vise que sa facturation');

select tests.anonyme();
select is(jsonb_array_length(offres_abonnement_publiques()), 4, 'les quatre prix sont publics');
select is((select e ->> 'prix_centimes' from jsonb_array_elements(offres_abonnement_publiques()) e where e ->> 'formule' = 'signature' and e ->> 'periode' = 'mensuel'),
  '1900', 'avec le prix de l''offre');
select throws_ok($$ select * from offres_abonnement $$, '42501', null, 'la table des offres n''est pas lisible directement');

-- ------------------------------------------------------------------
-- Commande au prix de l'offre, code promo par-dessus
-- ------------------------------------------------------------------
select tests.admin();
insert into codes_promo (code, type, valeur, cycles, fin) values ('MOITIE', 'pourcentage', 50, 1, now() + interval '30 days');

select tests.connecter(pg_temp.id('cyp'));
select is(apercu_commande('signature', 'mensuel', 'MOITIE') - 'code' - 'offre',
  '{"formule": "signature", "periode": "mensuel", "prix_base_centimes": 2900, "prix_centimes": 1900, "remise_centimes": 950, "total_centimes": 950}'::jsonb,
  'le code s''applique au prix de l''offre');

select is(creer_commande('signature', 'mensuel') - 'id' - 'created_at' - 'payee_at' - 'jusqua',
  '{"formule": "signature", "periode": "mensuel", "prix_base_centimes": 2900, "offre_libelle": "Offre de lancement", "cycles_offre": 3,
    "prix_centimes": 1900, "remise_centimes": 0, "total_centimes": 1900, "cycles_remise": 0, "code_promo": null, "statut": "en_attente", "fournisseur": "stripe"}'::jsonb,
  'la commande garde le prix de base, l''offre et le prix payé');

-- Offre non cumulable : le code est refusé pendant l'offre.
select tests.admin();
update offres_abonnement set cumulable_code = false where libelle = 'Offre de lancement';
select tests.connecter(pg_temp.id('cyp'));
select is(apercu_commande('signature', 'mensuel', 'MOITIE') #>> '{code,motif}', 'non_cumulable', 'offre non cumulable : code refusé');
select throws_ok($$ select creer_commande('signature', 'mensuel', 'MOITIE') $$, 'P0001', 'code_non_cumulable', 'et la commande avec ce code aussi');
select is(apercu_commande('signature', 'annuel', 'MOITIE') #>> '{code,valide}', 'true', 'sans offre sur l''année, le code reste valable');

-- Fin de l'offre : retour au prix de base.
select tests.admin();
update offres_abonnement set fin = now() - interval '1 second', debut = now() - interval '1 day' where formule = 'signature' and periode = 'mensuel' and actif;
select is(prix_du_moment('signature', 'mensuel') ->> 'prix_centimes', '2900', 'offre terminée : prix de base');

select * from finish();
rollback;
