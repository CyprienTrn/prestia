-- Widget de réservation : création, réglages, lecture publique, réservation marquée, suivi, droits.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('cyp_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('zoe_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio')),
  ('lea_user', tests.creer_compte('lea@client.test', 'client', 'Léa Martin'));
insert into t select 'cyp', tests.creer_pro(pg_temp.id('cyp_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'zoe', tests.creer_pro(pg_temp.id('zoe_user'), 'studio-zoe', 'Studio Zoé');

update pros set horaires_semaine = (
  select jsonb_object_agg(j::text, '{"ouvert": true, "plages": [{"debut": "09:00", "fin": "19:00"}]}'::jsonb)
  from generate_series(0, 6) j
) where id = pg_temp.id('cyp');
insert into reglages_pro (pro_id, slug, nom_atelier, delai_min_heures, horizon_jours, pas_creneaux_minutes, battement_minutes) values
  (pg_temp.id('cyp'), 'atelier-cyp', 'Atelier Cyp', 2, 60, 30, 0)
on conflict (pro_id) do update set slug = excluded.slug, delai_min_heures = 2, horizon_jours = 60, pas_creneaux_minutes = 30, battement_minutes = 0;
insert into t select 'pose', tests.creer_prestation(pg_temp.id('cyp'), 'Pose complète gel', 5500, 90);

create or replace function pg_temp.a(p_jours integer, p_heure text) returns timestamptz language sql as $$
  select (((now() at time zone 'Europe/Paris')::date + p_jours) + p_heure::time) at time zone 'Europe/Paris'
$$;
create or replace function pg_temp.reserver(p_cle text, p_debut timestamptz, p_site text default 'https://www.atelier-cyp.fr/tarifs') returns jsonb language sql as $$
  select widget_reserver(p_cle, p_site, pg_temp.id('pose'), p_debut, 'Léa', 'Martin', 'lea@client.test', '06 12 34 56 78', '', '[]'::jsonb)
$$;
grant execute on all functions in schema pg_temp to public;

-- ------------------------------------------------------------------
-- Création à la première ouverture
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp_user'));
select mon_widget() ->> 'cle' as cle \gset
select ok(:'cle' ~ '^[a-z0-9]{16}$', 'une clé publique est créée à la première ouverture');
select is(mon_widget() ->> 'cle', :'cle', 'la clé reste la même ensuite');
select is(mon_widget() -> 'suivi' ->> 'total', '0', 'aucune réservation par le widget pour l''instant');
select is((select count(*)::int from widgets_reservation), 1, 'Cyp ne voit que son widget');

select tests.connecter(pg_temp.id('lea_user'));
select throws_ok($$ select mon_widget() $$, 'P0001', 'pro_introuvable', 'un client n''a pas de widget');
select tests.anonyme();
select throws_ok($$ select mon_widget() $$, '42501', null, 'sans connexion : refusé');

-- ------------------------------------------------------------------
-- Réglages
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp_user'));
select is(
  widget_enregistrer('{"version": 1, "style": {"teinte": "#47735C"}}', array['https://www.Atelier-Cyp.fr/reserver', 'atelier-cyp.fr', 'localhost:5173', ' '], true) -> 'domaines',
  '["atelier-cyp.fr", "localhost"]'::jsonb,
  'sites nettoyés (protocole, www, chemin, port), sans doublon ni vide'
);
select throws_ok($$ select widget_enregistrer('{}', array['pas un site'], true) $$, 'P0001', 'domaine_invalide', 'site invalide refusé');
select throws_ok($$ select widget_enregistrer('[]', '{}', true) $$, 'P0001', 'reglages_invalides', 'réglages : un objet');
select throws_ok(format('select widget_enregistrer(%L::jsonb, %L, true)', jsonb_build_object('x', repeat('a', 30000)), '{}'), 'P0001', 'reglages_invalides', 'réglages : taille limitée');
select throws_ok($$ insert into widgets_reservation (pro_id) values (gen_random_uuid()) $$, '42501', null, 'pas d''écriture directe dans la table');
select is(mon_widget() #>> '{reglages,style,teinte}', '#47735C', 'réglages enregistrés');

-- ------------------------------------------------------------------
-- Lecture publique
-- ------------------------------------------------------------------
select tests.anonyme();
select is(widget_public(:'cle') - 'reglages',
  '{"slug": "atelier-cyp", "actif": true, "domaines": ["atelier-cyp.fr", "localhost"], "signature": false}'::jsonb,
  'un visiteur lit le widget : page, état, sites, formule');
select is(widget_public(upper(:'cle')) ->> 'slug', 'atelier-cyp', 'clé lue sans tenir compte des majuscules');
select is(widget_public('inconnue000000'), null, 'clé inconnue : rien');
select throws_ok($$ select * from widgets_reservation $$, '42501', null, 'la table reste fermée aux visiteurs');

select tests.admin();
insert into abonnements (pro_id, formule) values (pg_temp.id('cyp'), 'signature') on conflict (pro_id) do update set formule = 'signature', jusqua = null;
select tests.anonyme();
select is(widget_public(:'cle') ->> 'signature', 'true', 'formule Signature annoncée au widget (style avancé)');

-- ------------------------------------------------------------------
-- Réservation par le widget
-- ------------------------------------------------------------------
select lives_ok(format($$ insert into t select 'r1', (pg_temp.reserver(%L, pg_temp.a(5, '10:00')) ->> 'id')::uuid $$, :'cle'), 'un visiteur réserve par le widget');
select tests.admin();
select is((select origine || ' | ' || origine_site || ' | ' || en_ligne::text || ' | ' || prix_centimes from rendez_vous where id = pg_temp.id('r1')),
  'widget | atelier-cyp.fr | true | 5500', 'rendez-vous marqué « widget », avec le site d''origine, même prix qu''en ligne');
select ok((select origine_le > now() - interval '1 minute' from rendez_vous where id = pg_temp.id('r1')), 'moment de la réservation noté');
select is(current_setting('prestia.origine', true), '', 'la marque ne déborde pas sur la suite de la transaction');

select tests.anonyme();
select lives_ok($$ insert into t select 'r2', (reserver_en_ligne('atelier-cyp', pg_temp.id('pose'), pg_temp.a(6, '10:00'), 'Léa', 'Martin', 'lea@client.test', '0612345678') ->> 'id')::uuid $$,
  'réservation depuis la page publique');
select tests.admin();
select is((select origine from rendez_vous where id = pg_temp.id('r2')), null, 'pas de marque hors widget');

select tests.anonyme();
select throws_ok(format($$ select pg_temp.reserver(%L, pg_temp.a(5, '10:00')) $$, :'cle'), 'P0001', 'creneau_indisponible', 'mêmes vérifications que la page publique');
select throws_ok($$ select pg_temp.reserver('inconnue000000', pg_temp.a(5, '12:00')) $$, 'P0001', 'pro_introuvable', 'clé inconnue');

select tests.connecter(pg_temp.id('cyp_user'));
select is(widget_enregistrer('{}', '{}', false) -> 'domaines', '[]'::jsonb, 'Cyp désactive son widget');
select tests.anonyme();
select is(widget_public(:'cle') ->> 'actif', 'false', 'le widget se sait désactivé');
select throws_ok(format($$ select pg_temp.reserver(%L, pg_temp.a(5, '14:00')) $$, :'cle'), 'P0001', 'widget_inactif', 'plus de réservation par un widget désactivé');

-- ------------------------------------------------------------------
-- Suivi
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp_user'));
select is((mon_widget() -> 'suivi') - 'derniere'::text,
  '{"jours30": 1, "total": 1, "montant30": 5500, "sites": [{"site": "atelier-cyp.fr", "reservations": 1}]}'::jsonb,
  'suivi : réservations par le widget, montant, sites');
select tests.connecter(pg_temp.id('zoe_user'));
select is(mon_widget() -> 'suivi' ->> 'total', '0', 'Zoé ne voit pas les réservations de Cyp');

-- ------------------------------------------------------------------
-- Nouvelle clé
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp_user'));
select widget_nouvelle_cle() as nouvelle \gset
select isnt(:'nouvelle'::text, :'cle'::text, 'nouvelle clé');
select tests.anonyme();
select is(widget_public(:'cle'), null, 'l''ancien code ne fonctionne plus');
select is(widget_public(:'nouvelle') ->> 'slug', 'atelier-cyp', 'le nouveau code fonctionne');

select * from finish();
rollback;
