-- Réservation en ligne : vérifications de la base (horaires, exceptions, chevauchements, options, prix, fiche client).
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('autre_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'autre', tests.creer_pro(pg_temp.id('autre_user'), 'studio-zoe', 'Studio Zoé');

-- Tous les jours : 9 h – 12 h 30 et 14 h – 19 h. Délai 2 h, horizon 60 jours, grille de 30 min, 15 min entre deux rendez-vous.
update pros set horaires_semaine = (
  select jsonb_object_agg(j::text, '{"ouvert": true, "plages": [{"debut": "09:00", "fin": "12:30"}, {"debut": "14:00", "fin": "19:00"}]}'::jsonb)
  from generate_series(0, 6) j
) where id in (pg_temp.id('pro'), pg_temp.id('autre'));
insert into reglages_pro (pro_id, slug, nom_atelier, delai_min_heures, horizon_jours, pas_creneaux_minutes, battement_minutes) values
  (pg_temp.id('pro'), 'atelier-cyp', 'Atelier Cyp', 2, 60, 30, 15),
  (pg_temp.id('autre'), 'studio-zoe', 'Studio Zoé', 2, 60, 30, 0)
on conflict (pro_id) do update set slug = excluded.slug, delai_min_heures = 2, horizon_jours = 60, pas_creneaux_minutes = 30, battement_minutes = excluded.battement_minutes;

insert into t select 'pose', tests.creer_prestation(pg_temp.id('pro'), 'Pose complète gel', 5500, 90);
insert into t select 'remplissage', tests.creer_prestation(pg_temp.id('pro'), 'Remplissage', 4200, 60);
insert into t select 'manucure', tests.creer_prestation(pg_temp.id('pro'), 'Manucure', 2000, 30);
insert into t select 'masquee', tests.creer_prestation(pg_temp.id('pro'), 'Masquée', 1000, 30);
insert into t select 'zoe_pose', tests.creer_prestation(pg_temp.id('autre'), 'Pose Zoé', 6000, 90);
insert into options_prestations (id, pro_id, nom, prix_centimes, duree_minutes)
values ('00000000-0000-0000-0000-00000000c001', pg_temp.id('pro'), 'Soin des cuticules', 800, 10);
update prestations set visible = false where id = pg_temp.id('masquee');
update prestations set pause_minutes = 30 where id = pg_temp.id('remplissage');
update prestations set options = jsonb_build_array(
  jsonb_build_object('id', 'nailart', 'nom', 'Nail art', 'description', '', 'prixCentimes', 500, 'dureeMinutes', 10, 'unite', 'ongle'),
  jsonb_build_object('id', 'depose', 'nom', 'Dépose', 'description', '', 'prixCentimes', 1000, 'dureeMinutes', 15, 'unite', 'forfait'),
  '00000000-0000-0000-0000-00000000c001'::text
) where id = pg_temp.id('pose');

-- Heure locale (Paris) dans N jours.
create or replace function pg_temp.a(p_jours integer, p_heure text) returns timestamptz language sql as $$
  select (((now() at time zone 'Europe/Paris')::date + p_jours) + p_heure::time) at time zone 'Europe/Paris'
$$;
create or replace function pg_temp.reserver(
  p_debut timestamptz, p_prestation text default 'pose', p_options jsonb default '[]', p_email text default 'lea@client.test', p_slug text default 'atelier-cyp'
) returns jsonb language sql as $$
  select reserver_en_ligne(p_slug, pg_temp.id(p_prestation), p_debut, 'Léa', 'Martin', p_email, '06 12 34 56 78', 'Forme amande', p_options)
$$;
grant execute on all functions in schema pg_temp to public;

-- ------------------------------------------------------------------
-- Réservation simple
-- ------------------------------------------------------------------
select tests.anonyme();
select lives_ok($$ insert into t select 'r1', (pg_temp.reserver(pg_temp.a(7, '10:00')) ->> 'id')::uuid $$, 'un visiteur réserve sans compte');
select tests.admin();
select is(
  (select jsonb_build_object('prix', prix_centimes, 'en_ligne', en_ligne, 'nom', cliente_nom, 'email', cliente_email, 'note', note, 'prestation', prestation_nom)
   from rendez_vous where id = pg_temp.id('r1')),
  '{"prix": 5500, "en_ligne": true, "nom": "Léa Martin", "email": "lea@client.test", "note": "Forme amande", "prestation": "Pose complète gel"}'::jsonb,
  'le rendez-vous est enregistré avec le prix de la prestation'
);
select is((select fin - debut from rendez_vous where id = pg_temp.id('r1')), interval '90 minutes', 'il dure le temps de la prestation');
select isnt((select cliente_id from rendez_vous where id = pg_temp.id('r1')), null, 'il est rattaché à une fiche client');
select is((select count(*)::int from clientes where pro_id = pg_temp.id('pro') and email = 'lea@client.test'), 1, 'fiche créée à partir des coordonnées');

-- ------------------------------------------------------------------
-- Chevauchements
-- ------------------------------------------------------------------
select tests.anonyme();
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '10:00'), 'manucure') $$, 'P0001', 'creneau_indisponible', 'le même créneau ne se prend pas deux fois');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '09:00'), 'remplissage') $$, 'P0001', 'creneau_indisponible', 'un rendez-vous qui empiète sur le suivant est refusé');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '11:30'), 'manucure') $$, 'P0001', 'creneau_indisponible', '15 min entre deux rendez-vous : 11 h 30 est trop tôt');
select lives_ok($$ select pg_temp.reserver(pg_temp.a(7, '12:00'), 'manucure') $$, '12 h passe (fin à 11 h 30 + 15 min)');

-- La pause de la prestation compte : remplissage (60 min + 30 min de pause) avant une manucure à 18 h.
select lives_ok($$ select pg_temp.reserver(pg_temp.a(7, '18:00'), 'manucure') $$, 'manucure à 18 h');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '16:30'), 'remplissage') $$, 'P0001', 'creneau_indisponible',
  'remplissage à 16 h 30 : fin 17 h 30 + 30 min de pause + 15 min empiète sur 18 h');
select lives_ok($$ select pg_temp.reserver(pg_temp.a(7, '16:00'), 'remplissage') $$, 'remplissage à 16 h : tout tient avant 18 h');

-- Un rendez-vous annulé libère son créneau (si la colonne statut existe).
select tests.admin();
do $$
begin
  if tests.colonne('public.rendez_vous', 'statut') then
    execute 'update public.rendez_vous set statut = ''annule'' where id = $1' using pg_temp.id('r1');
  else
    delete from public.rendez_vous where id = pg_temp.id('r1');
  end if;
end;
$$;
select tests.anonyme();
select lives_ok($$ select pg_temp.reserver(pg_temp.a(7, '10:00'), 'manucure') $$, 'créneau libéré : de nouveau réservable');

-- Les rendez-vous d'un autre professionnel ne gênent pas.
select lives_ok($$ select pg_temp.reserver(pg_temp.a(7, '10:00'), 'zoe_pose', '[]', 'lea@client.test', 'studio-zoe') $$, 'chaque agenda est indépendant');

-- ------------------------------------------------------------------
-- Horaires, grille, délai, horizon
-- ------------------------------------------------------------------
select throws_ok($$ select pg_temp.reserver(pg_temp.a(8, '13:00'), 'manucure') $$, 'P0001', 'hors_horaires', 'pas pendant la pause de midi');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(8, '08:30'), 'manucure') $$, 'P0001', 'hors_horaires', 'pas avant l''ouverture');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(8, '12:00'), 'remplissage') $$, 'P0001', 'hors_horaires', 'la prestation doit finir avant la fermeture (12 h 30)');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(8, '18:30'), 'pose') $$, 'P0001', 'hors_horaires', 'ni après 19 h');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(8, '10:15'), 'manucure') $$, 'P0001', 'creneau_indisponible', 'hors de la grille de 30 min');
select throws_ok(
  $$ select pg_temp.reserver((date_trunc('hour', now() at time zone 'Europe/Paris') + interval '1 hour') at time zone 'Europe/Paris', 'manucure') $$,
  'P0001', 'delai_depasse', 'moins de 2 h à l''avance'
);
select throws_ok($$ select pg_temp.reserver(pg_temp.a(62, '10:00'), 'manucure') $$, 'P0001', 'trop_loin', 'au-delà de l''horizon de 60 jours');

-- ------------------------------------------------------------------
-- Congés, fermetures, ouverture exceptionnelle
-- ------------------------------------------------------------------
select tests.admin();
insert into exceptions_planning (pro_id, type, date_debut, date_fin, heure_debut, heure_fin) values
  (pg_temp.id('pro'), 'conges', (now() at time zone 'Europe/Paris')::date + 9, (now() at time zone 'Europe/Paris')::date + 10, null, null),
  (pg_temp.id('pro'), 'fermeture', (now() at time zone 'Europe/Paris')::date + 11, (now() at time zone 'Europe/Paris')::date + 11, '10:00', '11:00'),
  (pg_temp.id('pro'), 'fermeture', (now() at time zone 'Europe/Paris')::date + 12, (now() at time zone 'Europe/Paris')::date + 12, null, null),
  (pg_temp.id('pro'), 'ouverture', (now() at time zone 'Europe/Paris')::date + 13, (now() at time zone 'Europe/Paris')::date + 13, '19:00', '22:00');
select tests.anonyme();
select throws_ok($$ select pg_temp.reserver(pg_temp.a(9, '10:00'), 'manucure') $$, 'P0001', 'hors_horaires', 'en congés');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(11, '10:00'), 'manucure') $$, 'P0001', 'hors_horaires', 'fermeture de 10 h à 11 h');
select lives_ok($$ select pg_temp.reserver(pg_temp.a(11, '11:00'), 'manucure', '[]', 'matin@client.test') $$, '11 h, après la fermeture partielle');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(12, '15:00'), 'manucure') $$, 'P0001', 'hors_horaires', 'fermé toute la journée');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(13, '10:00'), 'manucure') $$, 'P0001', 'hors_horaires', 'l''ouverture exceptionnelle remplace les horaires habituels');
select lives_ok($$ select pg_temp.reserver(pg_temp.a(13, '20:00'), 'manucure', '[]', 'soir@client.test') $$, '20 h, pendant l''ouverture exceptionnelle');

-- ------------------------------------------------------------------
-- Options et prix
-- ------------------------------------------------------------------
select is(
  pg_temp.reserver(pg_temp.a(14, '09:00'), 'pose', '[{"id": "nailart", "quantite": 2}, {"id": "depose"}]', 'ines@client.test') - 'id' - 'debut' - 'fin' - 'options' - 'collaborateur',
  '{"prestation": "Pose complète gel", "prix_centimes": 7500, "prix_initial_centimes": null, "promotion_motif": null}'::jsonb,
  'options : 55 € + 2 × 5 € de nail art + 10 € de dépose'
);
select tests.admin();
select is(
  (select fin - debut from rendez_vous where cliente_email = 'ines@client.test'),
  interval '125 minutes', 'durée : 90 + 2 × 10 + 15 min'
);
select is(
  (select options_choisies from rendez_vous where cliente_email = 'ines@client.test'),
  '[{"id": "nailart", "nom": "Nail art", "quantite": 2, "unite": "ongle", "prix_centimes": 1000, "duree_minutes": 20},
    {"id": "depose", "nom": "Dépose", "quantite": 1, "unite": "forfait", "prix_centimes": 1000, "duree_minutes": 15}]'::jsonb,
  'les options choisies restent sur le rendez-vous'
);
select tests.anonyme();
select is(
  (pg_temp.reserver(pg_temp.a(14, '14:00'), 'pose', '[{"id": "00000000-0000-0000-0000-00000000c001"}]', 'ines@client.test') ->> 'prix_centimes')::int,
  6300, 'une option du catalogue, référencée par la prestation'
);
select throws_ok($$ select pg_temp.reserver(pg_temp.a(15, '09:00'), 'pose', '[{"id": "inconnue"}]') $$, 'P0001', 'option_inconnue', 'option inconnue');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(15, '09:00'), 'manucure', '[{"id": "depose"}]') $$, 'P0001', 'option_inconnue', 'option d''une autre prestation');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(15, '09:00'), 'pose', '[{"id": "depose"}, {"id": "depose"}]') $$, 'P0001', 'option_inconnue', 'option en double');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(15, '09:00'), 'pose', '[{"id": "nailart", "quantite": 11}]') $$, 'P0001', 'option_inconnue', 'dix ongles au plus');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(15, '11:00'), 'pose', '[{"id": "depose"}]') $$, 'P0001', 'hors_horaires',
  'les options allongent le rendez-vous : 11 h + 105 min dépasse 12 h 30');

-- Promotion : sur la prestation, pas sur les options.
select tests.admin();
insert into promotions (pro_id, motif, type, valeur, debut) values (pg_temp.id('pro'), 'Noël', 'pourcentage', 20, now() - interval '1 day');
select tests.anonyme();
select is(
  pg_temp.reserver(pg_temp.a(16, '09:00'), 'pose', '[{"id": "depose"}]', 'noe@client.test') - 'id' - 'debut' - 'fin' - 'options' - 'prestation' - 'collaborateur',
  '{"prix_centimes": 5400, "prix_initial_centimes": 6500, "promotion_motif": "Noël"}'::jsonb,
  '55 € − 20 % + 10 € de dépose = 54 € (au lieu de 65 €)'
);
select tests.admin();
select is(
  (select jsonb_build_object('prix', prix_centimes, 'initial', prix_initial_centimes, 'motif', promotion_motif) from rendez_vous where cliente_email = 'noe@client.test'),
  '{"prix": 5400, "initial": 6500, "motif": "Noël"}'::jsonb,
  'le déclencheur des promotions garde le prix calculé à la réservation'
);
delete from promotions where pro_id = pg_temp.id('pro');

-- ------------------------------------------------------------------
-- Refus
-- ------------------------------------------------------------------
select tests.anonyme();
select throws_ok($$ select reserver_en_ligne('atelier-cyp', pg_temp.id('manucure'), pg_temp.a(20, '10:00'), 'Léa', 'Martin', 'pas-un-mail', '0612345678') $$,
  'P0001', 'coordonnees_invalides', 'e-mail invalide');
select throws_ok($$ select reserver_en_ligne('atelier-cyp', pg_temp.id('manucure'), pg_temp.a(20, '10:00'), 'Léa', 'Martin', 'lea@client.test', '0612') $$,
  'P0001', 'coordonnees_invalides', 'téléphone trop court');
select throws_ok($$ select reserver_en_ligne('atelier-cyp', pg_temp.id('manucure'), pg_temp.a(20, '10:00'), ' ', 'Martin', 'lea@client.test', '0612345678') $$,
  'P0001', 'coordonnees_invalides', 'prénom vide');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(20, '10:00'), 'masquee') $$, 'P0001', 'prestation_introuvable', 'prestation masquée');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(20, '10:00'), 'zoe_pose') $$, 'P0001', 'prestation_introuvable', 'prestation d''un autre professionnel');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(20, '10:00'), 'manucure', '[]', 'lea@client.test', 'inconnu') $$, 'P0001', 'pro_introuvable', 'adresse de page inconnue');

-- Pas plus de 5 rendez-vous à venir par adresse e-mail.
select tests.admin();
delete from rendez_vous where pro_id = pg_temp.id('pro') and cliente_email = 'serie@client.test';
select tests.anonyme();
select lives_ok($$
  select pg_temp.reserver(pg_temp.a(30 + n, '10:00'), 'manucure', '[]', 'serie@client.test') from generate_series(1, 5) n
$$, 'cinq rendez-vous');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(40, '10:00'), 'manucure', '[]', 'serie@client.test') $$, 'P0001', 'limite_atteinte', 'le sixième est refusé');

-- Même client : la fiche est réutilisée.
select tests.admin();
select is((select count(distinct cliente_id)::int from rendez_vous where cliente_email = 'serie@client.test'), 1, 'une seule fiche pour un même client');

-- ------------------------------------------------------------------
-- Insertion directe : réservée au professionnel
-- ------------------------------------------------------------------
select is((select count(*)::int from pg_policies where tablename = 'rendez_vous' and policyname = 'Les clientes créent leurs propres rendez-vous'), 0,
  'l''ancienne règle ouverte à tous est retirée');
select is((select with_check from pg_policies where tablename = 'rendez_vous' and policyname = 'Le pro ajoute ses rendez-vous') like '%auth.uid()%', true,
  'seul le professionnel ajoute directement un rendez-vous dans son agenda');

select * from finish();
rollback;
