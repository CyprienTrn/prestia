-- Horaires par jour : plages_habituelles et page_publique.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;

insert into t values ('pro_user', tests.creer_compte('horaires@prestia.test', 'pro', 'Atelier Horaires'));
insert into t select 'pro', tests.creer_pro((select id from t where cle = 'pro_user'), 'atelier-horaires', 'Atelier Horaires');

-- Mardi : pause à midi ; samedi : 9 h – 16 h ; lundi : fermé. Les autres jours suivent les anciennes colonnes.
update pros set
  jours_ouverts = '{2,3,4,5,6}',
  heure_ouverture = 9,
  heure_fermeture = 19,
  horaires_semaine = jsonb_build_object(
    '1', jsonb_build_object('ouvert', false, 'plages', jsonb_build_array(jsonb_build_object('debut', '09:00', 'fin', '19:00'))),
    '2', jsonb_build_object('ouvert', true, 'plages', jsonb_build_array(
           jsonb_build_object('debut', '09:00', 'fin', '12:30'),
           jsonb_build_object('debut', '14:00', 'fin', '19:00'))),
    '6', jsonb_build_object('ouvert', true, 'plages', jsonb_build_array(jsonb_build_object('debut', '09:00', 'fin', '16:00')))
  )
where id = (select id from t where cle = 'pro');

-- Semaine du lundi 23 novembre 2026.
select results_eq(
  $$ select debut, fin from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-24') $$,
  $$ values (time '09:00', time '12:30'), (time '14:00', time '19:00') $$,
  'mardi : deux plages, pause comprise'
);

select results_eq(
  $$ select debut, fin from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-28') $$,
  $$ values (time '09:00', time '16:00') $$,
  'samedi : horaires propres au jour'
);

select is_empty(
  $$ select * from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-23') $$,
  'lundi fermé : aucune plage'
);

select results_eq(
  $$ select debut, fin from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-25') $$,
  $$ values (time '09:00', time '19:00') $$,
  'mercredi absent du détail : les anciennes colonnes s''appliquent'
);

select is_empty(
  $$ select * from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-29') $$,
  'dimanche absent du détail et hors des jours ouverts : fermé'
);

-- Une fermeture à minuit (24:00) reste valide.
update pros set horaires_semaine = horaires_semaine || jsonb_build_object(
  '5', jsonb_build_object('ouvert', true, 'plages', jsonb_build_array(jsonb_build_object('debut', '18:00', 'fin', '24:00'))))
where id = (select id from t where cle = 'pro');
select results_eq(
  $$ select fin from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-27') $$,
  $$ values (time '23:59:59') $$,
  'fermeture à minuit acceptée'
);

-- Accessible aux visiteurs, pour le calcul des créneaux.
select tests.anonyme();
select isnt_empty(
  $$ select * from plages_habituelles((select id from t where cle = 'pro'), date '2026-11-24') $$,
  'un visiteur peut lire les plages'
);
select tests.admin();

-- La page publique transmet le détail par jour.
select tests.anonyme();
select ok(
  (select (page_publique('atelier-horaires') -> 'semaine' -> 'horaires_semaine' -> '2' -> 'plages') @> '[{"debut": "14:00"}]'::jsonb),
  'page_publique contient le détail des horaires'
);
select tests.admin();

-- Garde-fou : la colonne n'accepte qu'un objet JSON.
select throws_ok(
  $$ update pros set horaires_semaine = '[]'::jsonb where id = (select id from t where cle = 'pro') $$,
  '23514',
  null,
  'horaires_semaine doit être un objet'
);

select * from finish();
rollback;
