-- Équipe : collaborateurs, limite de la formule, horaires par personne, réservation par personne,
-- invitation et espace en lecture du collaborateur.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('autre_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio')),
  ('lea_user', tests.creer_compte('lea@equipe.test', 'client', 'Léa Bernard')),
  ('intrus_user', tests.creer_compte('intrus@exemple.test', 'client', 'Intrus'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'autre', tests.creer_pro(pg_temp.id('autre_user'), 'studio-zoe', 'Studio Zoé');

-- Salon : tous les jours 9 h – 18 h. Grille de 30 min, délai 2 h, pas de battement.
update pros set horaires_semaine = (
  select jsonb_object_agg(j::text, '{"ouvert": true, "plages": [{"debut": "09:00", "fin": "18:00"}]}'::jsonb) from generate_series(0, 6) j
) where id = pg_temp.id('pro');
insert into reglages_pro (pro_id, slug, nom_atelier, delai_min_heures, horizon_jours, pas_creneaux_minutes, battement_minutes)
values (pg_temp.id('pro'), 'atelier-cyp', 'Atelier Cyp', 2, 60, 30, 0)
on conflict (pro_id) do update set slug = excluded.slug, delai_min_heures = 2, horizon_jours = 60, pas_creneaux_minutes = 30, battement_minutes = 0;

insert into t select 'pose', tests.creer_prestation(pg_temp.id('pro'), 'Pose complète gel', 5500, 90);
insert into t select 'manucure', tests.creer_prestation(pg_temp.id('pro'), 'Manucure', 2000, 30);
insert into t select 'zoe_pose', tests.creer_prestation(pg_temp.id('autre'), 'Pose Zoé', 6000, 90);

create or replace function pg_temp.a(p_jours integer, p_heure text) returns timestamptz language sql as $$
  select (((now() at time zone 'Europe/Paris')::date + p_jours) + p_heure::time) at time zone 'Europe/Paris'
$$;
create or replace function pg_temp.reserver(p_debut timestamptz, p_prestation text, p_collab uuid default null, p_email text default 'client@client.test')
returns jsonb language sql as $$
  select reserver_en_ligne('atelier-cyp', pg_temp.id(p_prestation), p_debut, 'Inès', 'Petit', p_email,
    '06' || lpad((abs(hashtext(p_email)) % 100000000)::text, 8, '0'), '', '[]', p_collab)
$$;
create or replace function pg_temp.qui(p_resultat jsonb) returns text language sql as $$ select p_resultat #>> '{collaborateur,prenom}' $$;
grant execute on all functions in schema pg_temp to public;
create temp table invitation (r jsonb) on commit drop;
grant all on invitation to public;

-- ------------------------------------------------------------------
-- Titulaire
-- ------------------------------------------------------------------
select is(
  (select jsonb_build_object('prenom', prenom, 'titulaire', titulaire, 'actif', actif, 'reservable', reservable) from collaborateurs where pro_id = pg_temp.id('pro')),
  '{"prenom": "Cyp", "titulaire": true, "actif": true, "reservable": true}'::jsonb,
  'un professionnel créé a son titulaire dans l''équipe (prénom du profil)'
);
insert into t select 'titulaire', id from collaborateurs where pro_id = pg_temp.id('pro') and titulaire;
select is((select count(*)::int from pros p where not exists (select 1 from collaborateurs c where c.pro_id = p.id and c.titulaire)), 0, 'chaque professionnel a un titulaire');
update collaborateurs set actif = false where id = pg_temp.id('titulaire');
select ok((select actif from collaborateurs where id = pg_temp.id('titulaire')), 'le titulaire reste actif');

-- ------------------------------------------------------------------
-- Droits du titulaire sur son équipe
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
select lives_ok(
  $$ with x as (insert into collaborateurs (pro_id, prenom, nom, email, couleur, ordre, horaires_semaine)
       values (pg_temp.id('pro'), ' Léa ', 'Bernard', ' LEA@equipe.test ', '#2F7A6B', 1,
               (select jsonb_object_agg(j::text, '{"ouvert": true, "plages": [{"debut": "13:00", "fin": "20:00"}]}'::jsonb) from generate_series(0, 6) j))
       returning id) insert into t select 'lea', id from x $$,
  'le titulaire ajoute une collaboratrice'
);
select is((select prenom || '|' || email from collaborateurs where id = pg_temp.id('lea')), 'Léa|lea@equipe.test', 'prénom et e-mail nettoyés');
select lives_ok(
  $$ with x as (insert into collaborateurs (pro_id, prenom, toutes_prestations, ordre) values (pg_temp.id('pro'), 'Maé', false, 2) returning id) insert into t select 'mae', id from x $$,
  'deuxième collaboratrice'
);
select lives_ok($$ insert into collaborateur_prestations values (pg_temp.id('mae'), pg_temp.id('manucure')) $$, 'Maé ne fait que la manucure');
select throws_ok($$ insert into collaborateur_prestations values (pg_temp.id('mae'), pg_temp.id('zoe_pose')) $$, 'P0001', 'prestation_introuvable', 'prestation d''un autre salon refusée');
select throws_ok(
  $$ insert into collaborateurs (pro_id, prenom, titulaire) values (pg_temp.id('pro'), 'Faux', true) $$,
  '42501', null, 'impossible de se déclarer titulaire'
);
select throws_ok($$ update collaborateurs set user_id = pg_temp.id('intrus_user') where id = pg_temp.id('lea') $$, '42501', null, 'impossible de rattacher un compte à la main');
select throws_ok($$ delete from collaborateurs where id = pg_temp.id('lea') $$, '42501', null, 'suppression directe refusée');
select is((select count(*)::int from collaborateurs), 3, 'le titulaire voit son équipe (3 personnes)');

select tests.connecter(pg_temp.id('autre_user'));
select is((select count(*)::int from collaborateurs where pro_id = pg_temp.id('pro')), 0, 'un autre professionnel ne voit pas cette équipe');
select throws_ok($$ insert into collaborateurs (pro_id, prenom) values (pg_temp.id('pro'), 'Pirate') $$, '42501', null, 'ni n''y ajoute personne');
select tests.anonyme();
select throws_ok($$ select count(*) from collaborateurs $$, '42501', null, 'un visiteur ne lit pas la table');

-- ------------------------------------------------------------------
-- Limite de la formule
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ insert into collaborateurs (pro_id, prenom) values (pg_temp.id('pro'), 'Quatrième') $$, 'P0001', 'limite_equipe', 'Essentiel : pas de quatrième personne active');
select lives_ok(
  $$ with x as (insert into collaborateurs (pro_id, prenom, actif, ordre) values (pg_temp.id('pro'), 'Jade', false, 3) returning id) insert into t select 'zoe', id from x $$,
  'une personne inactive peut être enregistrée'
);
select throws_ok($$ update collaborateurs set actif = true where id = pg_temp.id('zoe') $$, 'P0001', 'limite_equipe', 'mais pas activée');
select tests.admin();
insert into abonnements (pro_id, formule) values (pg_temp.id('pro'), 'signature');
select tests.connecter(pg_temp.id('pro_user'));
select lives_ok($$ update collaborateurs set actif = true where id = pg_temp.id('zoe') $$, 'Signature : sans limite');
select tests.admin();
select is((select count(*)::int from equipe_en_service(pg_temp.id('pro'))), 4, 'quatre personnes en service');
delete from abonnements where pro_id = pg_temp.id('pro');
select is(
  (select array_agg(c.prenom order by c.ordre) from collaborateurs c where c.id in (select equipe_en_service(pg_temp.id('pro')))),
  array['Cyp', 'Léa', 'Maé'],
  'retour en Essentiel : la dernière de l''équipe est suspendue, sans être supprimée'
);
update collaborateurs set reservable = false where id = pg_temp.id('zoe');

-- ------------------------------------------------------------------
-- Rendez-vous rattachés
-- ------------------------------------------------------------------
insert into t select 'rdv_manuel', tests.creer_rdv(pg_temp.id('pro'), 'carnet@client.test', 'Carnet', pg_temp.a(20, '10:00'), pg_temp.id('pose'), false);
select is((select collaborateur_id from rendez_vous where id = pg_temp.id('rdv_manuel')), pg_temp.id('titulaire'), 'un rendez-vous saisi sans personne revient au titulaire');
select throws_ok(
  $$ update rendez_vous set collaborateur_id = (select id from collaborateurs where pro_id = pg_temp.id('autre')) where id = pg_temp.id('rdv_manuel') $$,
  'P0001', 'collaborateur_introuvable', 'une personne d''un autre salon est refusée'
);
select throws_ok(
  $$ insert into exceptions_planning (pro_id, collaborateur_id, type, date_debut, date_fin) values (pg_temp.id('autre'), pg_temp.id('lea'), 'conges', current_date, current_date) $$,
  'P0001', 'collaborateur_introuvable', 'des congés personnels restent dans le même salon'
);

-- ------------------------------------------------------------------
-- Horaires d'une personne
-- ------------------------------------------------------------------
select is(plages_collaborateur(pg_temp.id('titulaire'), current_date + 7), '{[540,1080)}'::int4multirange, 'le titulaire suit les horaires du salon');
select is(plages_collaborateur(pg_temp.id('lea'), current_date + 7), '{[780,1200)}'::int4multirange, 'Léa a ses propres horaires (13 h – 20 h)');
insert into exceptions_planning (pro_id, collaborateur_id, type, date_debut, date_fin) values (pg_temp.id('pro'), pg_temp.id('lea'), 'conges', current_date + 8, current_date + 8);
select is(plages_collaborateur(pg_temp.id('lea'), current_date + 8), '{}'::int4multirange, 'ses congés ferment sa journée');
select is(plages_collaborateur(pg_temp.id('titulaire'), current_date + 8), '{[540,1080)}'::int4multirange, 'sans toucher au reste de l''équipe');
select is(plages_du_jour(pg_temp.id('pro'), current_date + 8), '{[540,1080)}'::int4multirange, 'ni aux horaires du salon');
insert into exceptions_planning (pro_id, type, date_debut, date_fin, heure_debut, heure_fin) values (pg_temp.id('pro'), 'ouverture', current_date + 9, current_date + 9, '18:00', '22:00');
select is(plages_collaborateur(pg_temp.id('titulaire'), current_date + 9), '{[1080,1320)}'::int4multirange, 'une ouverture exceptionnelle du salon vaut pour qui suit ses horaires');
select is(plages_collaborateur(pg_temp.id('lea'), current_date + 9), '{[780,1200)}'::int4multirange, 'pas pour qui a ses propres horaires');
insert into exceptions_planning (pro_id, type, date_debut, date_fin) values (pg_temp.id('pro'), 'fermeture', current_date + 10, current_date + 10);
select is(plages_collaborateur(pg_temp.id('lea'), current_date + 10), '{}'::int4multirange, 'une fermeture du salon vaut pour tous');
insert into exceptions_planning (pro_id, collaborateur_id, type, date_debut, date_fin, heure_debut, heure_fin)
values (pg_temp.id('pro'), pg_temp.id('lea'), 'fermeture', current_date + 11, current_date + 11, '15:00', '16:00');
select is(plages_collaborateur(pg_temp.id('lea'), current_date + 11), '{[780,900),[960,1200)}'::int4multirange, 'une absence de quelques heures retire ce créneau');

-- ------------------------------------------------------------------
-- Réservation en ligne
-- ------------------------------------------------------------------
select tests.anonyme();
select is(pg_temp.qui(pg_temp.reserver(pg_temp.a(7, '10:00'), 'pose')), 'Cyp', '« Peu importe » : la première personne libre, dans l''ordre de l''équipe');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '10:00'), 'pose', null, 'b@client.test') $$, 'P0001', 'creneau_indisponible', 'personne d''autre ne fait la pose à 10 h');
select is(pg_temp.qui(pg_temp.reserver(pg_temp.a(7, '10:00'), 'manucure', null, 'c@client.test')), 'Maé', 'la manucure de 10 h passe à Maé');
select is(pg_temp.qui(pg_temp.reserver(pg_temp.a(7, '14:00'), 'pose', pg_temp.id('lea'), 'd@client.test')), 'Léa', 'le client choisit Léa');
select is(pg_temp.qui(pg_temp.reserver(pg_temp.a(7, '17:00'), 'pose', null, 'e@client.test')), 'Léa', 'à 17 h, la pose de 90 min ne tient que chez Léa');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '19:00'), 'pose', null, 'f@client.test') $$, 'P0001', 'hors_horaires', 'au-delà des horaires de chacun');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '11:00'), 'pose', pg_temp.id('mae'), 'g@client.test') $$, 'P0001', 'collaborateur_introuvable', 'Maé ne fait pas la pose');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '15:00'), 'pose', pg_temp.id('zoe'), 'g@client.test') $$, 'P0001', 'collaborateur_introuvable', 'une personne non réservable ne se choisit pas');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(7, '14:30'), 'manucure', pg_temp.id('lea'), 'h@client.test') $$, 'P0001', 'creneau_indisponible', 'Léa est déjà prise');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(8, '14:00'), 'pose', pg_temp.id('lea'), 'i@client.test') $$, 'P0001', 'hors_horaires', 'Léa est en congés');
select is(pg_temp.qui(pg_temp.reserver(pg_temp.a(9, '20:00'), 'manucure', null, 'j@client.test')), 'Cyp', 'ouverture exceptionnelle du salon : le titulaire reçoit à 20 h');
select throws_ok($$ select pg_temp.reserver(pg_temp.a(10, '14:00'), 'manucure', null, 'k@client.test') $$, 'P0001', 'hors_horaires', 'salon fermé : personne');
select tests.admin();
select is(
  (select array_agg(c.prenom order by r.debut, c.prenom) from rendez_vous r join collaborateurs c on c.id = r.collaborateur_id
   where r.pro_id = pg_temp.id('pro') and r.debut::date = (pg_temp.a(7, '12:00'))::date),
  array['Cyp', 'Maé', 'Léa', 'Léa'],
  'chaque rendez-vous du jour est rangé chez sa personne'
);
select tests.anonyme();
select throws_ok(
  $$ select widget_reserver('cle-inconnue', 'https://site.test', pg_temp.id('pose'), pg_temp.a(7, '15:30'), 'A', 'B', 'w@client.test', '0612345678', '', '[]', pg_temp.id('lea')) $$,
  'P0001', 'pro_introuvable', 'le widget accepte le choix de la personne'
);

-- Suspendue : plus réservable.
select tests.admin();
update collaborateurs set ordre = 9 where id = pg_temp.id('mae');
update collaborateurs set reservable = true where id = pg_temp.id('zoe');
select tests.anonyme();
select throws_ok($$ select pg_temp.reserver(pg_temp.a(12, '10:00'), 'manucure', pg_temp.id('mae'), 'l@client.test') $$, 'P0001', 'collaborateur_introuvable', 'une personne suspendue (hors limite) ne se réserve pas');
select tests.admin();
update collaborateurs set ordre = 2 where id = pg_temp.id('mae');
update collaborateurs set reservable = false where id = pg_temp.id('zoe');

-- ------------------------------------------------------------------
-- Page publique
-- ------------------------------------------------------------------
select tests.anonyme();
select is(
  (select jsonb_agg(e ->> 'prenom') from jsonb_array_elements(page_publique('atelier-cyp') -> 'equipe') e),
  '["Cyp", "Léa", "Maé"]'::jsonb,
  'la page publique liste les personnes réservables, sans leur nom de famille'
);
select is(
  (select e -> 'prestations' from jsonb_array_elements(page_publique('atelier-cyp') -> 'equipe') e where e ->> 'prenom' = 'Maé'),
  jsonb_build_array(pg_temp.id('manucure')),
  'avec leurs prestations'
);
select ok(
  (select bool_and(o ? 'collaborateur_id') from jsonb_array_elements(page_publique('atelier-cyp') -> 'occupes') o),
  'chaque créneau pris indique sa personne'
);
select is(
  (select count(*)::int from jsonb_array_elements(page_publique('atelier-cyp') -> 'exceptions') e where e ->> 'collaborateur_id' = pg_temp.id('lea')::text),
  2,
  'les congés et absences personnels sont signalés comme tels'
);
select is(page_publique('adresse-inconnue'), null, 'adresse inconnue : rien');
select throws_ok($$ select page_publique_salon('atelier-cyp') $$, '42501', null, 'la fonction interne n''est pas exposée');

-- ------------------------------------------------------------------
-- Invitation
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select inviter_collaborateur(pg_temp.id('mae')) $$, 'P0001', 'email_requis', 'il faut une adresse e-mail');
select throws_ok($$ select inviter_collaborateur(pg_temp.id('titulaire')) $$, 'P0001', 'collaborateur_introuvable', 'le titulaire ne s''invite pas');
insert into invitation select inviter_collaborateur(pg_temp.id('lea'));
select is(char_length((select r ->> 'cle' from invitation)), 64, 'un lien d''invitation est créé');
select tests.admin();
select is(
  (select jsonb_build_object('type', type, 'destinataire', destinataire, 'prenom', donnees #>> '{invitation,prenom}') from emails where type = 'equipe_invitation'),
  '{"type": "equipe_invitation", "destinataire": "lea@equipe.test", "prenom": "Léa"}'::jsonb,
  'et envoyé par e-mail'
);
select ok(email_autorise('lea@equipe.test', 'equipe_invitation'), 'l''invitation part même sans accord pour les autres e-mails');

select tests.anonyme();
select is(
  invitation_equipe((select r ->> 'cle' from invitation)) - 'expire_le',
  '{"atelier": "Atelier Cyp", "prenom": "Léa", "email": "l***@equipe.test"}'::jsonb,
  'avant connexion : l''atelier, le prénom et l''adresse masquée'
);
select is(invitation_equipe('inconnue'), null, 'lien inconnu : rien');
select throws_ok($$ select rejoindre_equipe((select r ->> 'cle' from invitation)) $$, '42501', null, 'il faut être connecté');

select tests.connecter(pg_temp.id('intrus_user'));
select throws_ok($$ select rejoindre_equipe((select r ->> 'cle' from invitation)) $$, 'P0001', 'email_different', 'le lien ne vaut que pour l''adresse invitée');
select throws_ok($$ select mon_agenda_equipe(now(), now() + interval '7 days') $$, 'P0001', 'acces_refuse', 'sans équipe : pas d''agenda');
select is(mon_equipe(), null, 'sans équipe : rien');

select tests.connecter(pg_temp.id('lea_user'));
select is(rejoindre_equipe((select r ->> 'cle' from invitation)) ->> 'prenom', 'Léa', 'Léa rejoint l''équipe avec son compte');
select throws_ok($$ select rejoindre_equipe((select r ->> 'cle' from invitation)) $$, 'P0001', 'invitation_invalide', 'le lien ne sert qu''une fois');
select is(
  mon_equipe() - 'id' - 'horaires_semaine',
  '{"prenom": "Léa", "nom": "Bernard", "couleur": "#2F7A6B", "en_service": true, "atelier": {"nom": "Atelier Cyp", "slug": "atelier-cyp"}}'::jsonb,
  'sa fiche dans l''équipe'
);

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select inviter_collaborateur(pg_temp.id('lea')) $$, 'P0001', 'deja_rejoint', 'déjà dans l''équipe : pas de nouvelle invitation');

-- ------------------------------------------------------------------
-- Espace du collaborateur : ses rendez-vous, ses clients
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('lea_user'));
select is(
  (select jsonb_agg(r ->> 'prestation_nom') from jsonb_array_elements(mon_agenda_equipe(pg_temp.a(7, '00:00'), pg_temp.a(8, '00:00'))) r),
  '["Pose complète gel", "Pose complète gel"]'::jsonb,
  'Léa voit ses deux rendez-vous, pas ceux des autres'
);
select throws_ok($$ select mon_agenda_equipe(now(), now() + interval '90 days') $$, 'P0001', 'periode_invalide', 'période limitée');
select is((select count(*)::int from jsonb_array_elements(mes_clients_equipe())), 2, 'ses deux clients');
insert into t select 'cliente_lea', (select (c ->> 'id')::uuid from jsonb_array_elements(mes_clients_equipe()) c limit 1);
select tests.admin();
insert into t select 'cliente_cyp', cliente_id from rendez_vous where collaborateur_id = pg_temp.id('titulaire') and cliente_id is not null limit 1;
update clientes set notes_privees = 'Secret du salon' where id = pg_temp.id('cliente_lea');
select tests.connecter(pg_temp.id('lea_user'));
select ok(
  (select f ? 'fiche_technique' and not f ? 'notes_privees' and jsonb_array_length(f -> 'rendez_vous') = 1 from fiche_client_equipe(pg_temp.id('cliente_lea')) f),
  'la fiche de son client, sans les notes privées du salon'
);
select throws_ok($$ select fiche_client_equipe(pg_temp.id('cliente_cyp')) $$, 'P0001', 'acces_refuse', 'pas la fiche d''un client qu''elle ne reçoit pas');

select tests.admin();
update collaborateurs set actif = false where id = pg_temp.id('lea');
select tests.connecter(pg_temp.id('lea_user'));
select throws_ok($$ select mes_clients_equipe() $$, 'P0001', 'acces_suspendu', 'désactivée : plus d''accès');
select is((mon_equipe() ->> 'en_service')::boolean, false, 'elle sait que son accès est suspendu');
select tests.admin();
update collaborateurs set actif = false where id = pg_temp.id('zoe');
update collaborateurs set actif = true where id = pg_temp.id('lea');

-- ------------------------------------------------------------------
-- Attribution et retrait
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
insert into t select 'rdv_mae', (select r.id from rendez_vous r where r.collaborateur_id = pg_temp.id('mae') order by r.debut limit 1);
select lives_ok($$ select rdv_attribuer(pg_temp.id('rdv_manuel'), pg_temp.id('mae')) $$, 'le titulaire confie un rendez-vous à Maé');
select tests.admin();
select is((select collaborateur_id from rendez_vous where id = pg_temp.id('rdv_manuel')), pg_temp.id('mae'), 'le rendez-vous est chez Maé');
select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select rdv_attribuer(pg_temp.id('rdv_mae'), pg_temp.id('titulaire')) $$, 'P0001', 'creneau_indisponible', 'refusé si la personne est déjà prise (pose de 10 h)');
select lives_ok($$ select rdv_attribuer(pg_temp.id('rdv_mae'), pg_temp.id('titulaire'), true) $$, 'sauf à le forcer');
select tests.connecter(pg_temp.id('autre_user'));
select throws_ok($$ select rdv_attribuer(pg_temp.id('rdv_manuel'), pg_temp.id('lea')) $$, 'P0001', 'rendez_vous_introuvable', 'un autre professionnel n''y touche pas');
select throws_ok($$ select retirer_collaborateur(pg_temp.id('lea')) $$, 'P0001', 'collaborateur_introuvable', 'ni ne retire personne');

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select retirer_collaborateur(pg_temp.id('titulaire')) $$, 'P0001', 'collaborateur_introuvable', 'le titulaire ne se retire pas');
select is(retirer_collaborateur(pg_temp.id('lea')), 2, 'retirer Léa rend ses rendez-vous à venir au titulaire');
select tests.admin();
select is((select count(*)::int from rendez_vous where collaborateur_id is null and pro_id = pg_temp.id('pro')), 0, 'aucun rendez-vous sans personne');
select is((select count(*)::int from exceptions_planning where pro_id = pg_temp.id('pro') and collaborateur_id is not null), 0, 'ses congés partent avec elle');
select tests.connecter(pg_temp.id('lea_user'));
select is(mon_equipe(), null, 'son compte n''a plus accès');

select * from finish();
rollback;
