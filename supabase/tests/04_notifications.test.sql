-- Notifications : création par les déclencheurs, regroupement, préférences, rappels, accès.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
-- Notifications d'un compte, d'un type donné (lecture en administrateur).
create or replace function pg_temp.notifs(p_user text, p_type text)
returns setof notifications language sql as $$ select * from notifications where user_id = pg_temp.id(p_user) and type = p_type order by created_at $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('lea', tests.creer_compte('lea@exemple.test', 'client', 'Léa Martin')),
  ('zoe', tests.creer_compte('zoe@exemple.test', 'client', 'Zoé Bernard'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'pose', tests.creer_prestation(pg_temp.id('pro'), 'Pose complète gel', 5500, 90);

-- ------------------------------------------------------------------
-- Réservations
-- ------------------------------------------------------------------

insert into t select 'rdv1', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() + interval '3 days', pg_temp.id('pose'), true);

select results_eq(
  $$ select niveau, titre, lien, nombre from pg_temp.notifs('pro_user', 'pro_reservation') $$,
  $$ values ('important'::text, 'Nouvelle réservation'::text, '/espace/agenda'::text, 1) $$,
  'le pro est prévenu d''une réservation en ligne'
);
select ok(
  (select corps like 'Léa Martin · Pose complète gel · %' from pg_temp.notifs('pro_user', 'pro_reservation')),
  'avec le client, la prestation et la date'
);
select results_eq(
  $$ select niveau, titre, lien from pg_temp.notifs('lea', 'client_confirmation') $$,
  $$ values ('important'::text, 'Rendez-vous confirmé'::text, '/pros/atelier-cyp'::text) $$,
  'le client qui a un compte reçoit la confirmation'
);

-- Deuxième réservation non lue : regroupée.
insert into t select 'rdv2', tests.creer_rdv(pg_temp.id('pro'), 'zoe@exemple.test', 'Zoé Bernard', now() + interval '4 days', pg_temp.id('pose'), true);
select results_eq(
  $$ select count(*)::int, max(nombre), max(titre) from pg_temp.notifs('pro_user', 'pro_reservation') $$,
  $$ values (1, 2, '2 nouvelles réservations'::text) $$,
  'les réservations non lues se regroupent'
);

-- Une fois lue, la suivante crée une nouvelle notification.
update notifications set lu_at = now() where user_id = pg_temp.id('pro_user');
insert into t select 'rdv3', tests.creer_rdv(pg_temp.id('pro'), 'zoe@exemple.test', 'Zoé Bernard', now() + interval '5 days', pg_temp.id('pose'), true);
select is((select count(*)::int from pg_temp.notifs('pro_user', 'pro_reservation')), 2, 'après lecture, une nouvelle notification');

-- Rendez-vous saisi par le pro lui-même : pas de notification pour lui.
insert into t select 'rdv_saisi', tests.creer_rdv(pg_temp.id('pro'), 'zoe@exemple.test', 'Zoé Bernard', now() + interval '6 days', pg_temp.id('pose'), false);
select is((select count(*)::int from pg_temp.notifs('pro_user', 'pro_reservation')), 2, 'un rendez-vous saisi par le pro ne le notifie pas');

-- Rendez-vous passé (saisie a posteriori) : silence.
insert into t select 'rdv_passe', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() - interval '2 days', pg_temp.id('pose'), true);
select is((select count(*)::int from pg_temp.notifs('lea', 'client_confirmation')), 1, 'aucune notification pour un rendez-vous passé');

-- ------------------------------------------------------------------
-- Changements faits par le pro
-- ------------------------------------------------------------------

update rendez_vous set debut = debut + interval '1 day', fin = fin + interval '1 day' where id = pg_temp.id('rdv1');
select results_eq(
  $$ select titre, niveau from pg_temp.notifs('lea', 'client_changement') $$,
  $$ values ('Rendez-vous déplacé'::text, 'important'::text) $$,
  'le client est prévenu d''un déplacement'
);
delete from rendez_vous where id = pg_temp.id('rdv1');
select is((select count(*)::int from pg_temp.notifs('lea', 'client_changement')), 2, 'et l''annulation s''ajoute');
select ok(exists (select 1 from pg_temp.notifs('lea', 'client_changement') where titre = 'Rendez-vous annulé'), 'notification d''annulation');

-- ------------------------------------------------------------------
-- Préférences
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('pro_user'));
insert into notification_preferences (user_id, reglages) values (pg_temp.id('pro_user'), '{"pro_reservation": "off", "pro_resume": "important"}');
select throws_ok(
  $$ insert into notification_preferences (user_id, reglages) values (pg_temp.id('lea'), '{"client_rappel": "off"}') $$,
  '42501', null, 'on ne règle que ses propres préférences'
);

select tests.admin();
update notifications set lu_at = now() where user_id = pg_temp.id('pro_user');
insert into t select 'rdv4', tests.creer_rdv(pg_temp.id('pro'), 'zoe@exemple.test', 'Zoé Bernard', now() + interval '7 days', pg_temp.id('pose'), true);
select is((select count(*)::int from pg_temp.notifs('pro_user', 'pro_reservation')), 2, '« Jamais » : rien n''est créé');

update notification_preferences set reglages = '{"pro_reservation": "discret"}' where user_id = pg_temp.id('pro_user');
insert into t select 'rdv5', tests.creer_rdv(pg_temp.id('pro'), 'zoe@exemple.test', 'Zoé Bernard', now() + interval '8 days', pg_temp.id('pose'), true);
select is(
  (select niveau from pg_temp.notifs('pro_user', 'pro_reservation') where lu_at is null),
  'discret',
  '« Discret » : créée sans allumer la pastille'
);

-- ------------------------------------------------------------------
-- Messages : discrets et regroupés par conversation
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
insert into t select 'conv', ouvrir_conversation(pg_temp.id('pro'));
insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Bonjour');
insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Avez-vous un créneau ?');
select tests.admin();
select results_eq(
  $$ select niveau, nombre, titre, corps, lien from pg_temp.notifs('pro_user', 'pro_message') $$,
  $$ values ('discret'::text, 2, '2 nouveaux messages de Léa Martin'::text, 'Avez-vous un créneau ?'::text, '/espace/messages/' || pg_temp.id('conv')) $$,
  'les messages d''une conversation se regroupent, sans pastille'
);
select tests.connecter(pg_temp.id('pro_user'));
select marquer_conversation_lue(pg_temp.id('conv'));
select tests.admin();
select ok((select lu_at is not null from pg_temp.notifs('pro_user', 'pro_message')), 'lire la conversation marque sa notification comme lue');

select tests.connecter(pg_temp.id('pro_user'));
insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Oui, samedi 10 h.');
select tests.admin();
select results_eq(
  $$ select titre, lien from pg_temp.notifs('lea', 'client_message') $$,
  $$ values ('Nouveau message de Atelier Cyp'::text, '/messages/' || pg_temp.id('conv')) $$,
  'le client est prévenu de la réponse'
);

-- ------------------------------------------------------------------
-- Rappels et résumé du jour, créés à la lecture
-- ------------------------------------------------------------------

insert into t select 'rdv_demain', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() + interval '20 hours', pg_temp.id('pose'), false);
select tests.connecter(pg_temp.id('lea'));
select ok(exists (select 1 from mes_notifications() where type = 'client_rappel'), 'rappel créé à la lecture, la veille du rendez-vous');
select is((select count(*)::int from mes_notifications() where type = 'client_rappel'), 1, 'et une seule fois');
select ok((select titre ~ '^Rappel : rendez-vous (aujourd''hui|demain)$' from mes_notifications() where type = 'client_rappel'), 'intitulé du rappel');

select tests.admin();
insert into t select 'rdv_aujourdhui', tests.creer_rdv(
  pg_temp.id('pro'), 'zoe@exemple.test', 'Zoé Bernard',
  greatest(now() + interval '1 minute', date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' + interval '23 hours'),
  pg_temp.id('pose'), false);
select tests.connecter(pg_temp.id('pro_user'));
select results_eq(
  $$ select titre, niveau from mes_notifications() where type = 'pro_resume' $$,
  $$ values ('Votre journée'::text, 'discret'::text) $$,
  'résumé du jour pour le pro, discret par défaut'
);
select is((select count(*)::int from mes_notifications() where type = 'pro_resume'), 1, 'un seul résumé par jour');

-- ------------------------------------------------------------------
-- Accès
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('zoe'));
select ok(not exists (select 1 from notifications where user_id <> pg_temp.id('zoe')), 'chacun ne lit que ses notifications');
select throws_ok(
  $$ insert into notifications (user_id, type, titre) values (pg_temp.id('zoe'), 'pro_bon', 'Fausse') $$,
  '42501', null, 'aucune notification écrite depuis l''application'
);
select throws_ok(
  $$ select notifier(pg_temp.id('lea'), 'client_rappel', 'Faux', '', null) $$,
  '42501', null, 'notifier() est interne'
);

-- Tout marquer comme lu ne touche que ses propres notifications.
select tests.connecter(pg_temp.id('lea'));
select notifications_marquer_lues();
select tests.admin();
select is((select count(*)::int from notifications where user_id = pg_temp.id('lea') and lu_at is null), 0, 'le client a tout lu');
select ok(exists (select 1 from notifications where user_id = pg_temp.id('zoe') and lu_at is null), 'les notifications des autres restent non lues');

-- Masquer : la notification disparaît de la liste.
select tests.connecter(pg_temp.id('lea'));
insert into t select 'a_masquer', (select id from mes_notifications() where type = 'client_rappel');
select notification_masquer(pg_temp.id('a_masquer'));
select ok(not exists (select 1 from mes_notifications() where id = pg_temp.id('a_masquer')), 'une notification masquée n''est plus listée');
select is((select count(*)::int from mes_notifications() where type = 'client_rappel'), 0, 'et le rappel n''est pas recréé');

select tests.anonyme();
select throws_ok($$ select * from mes_notifications() $$, '42501', null, 'un visiteur n''a pas accès aux notifications');

select * from finish();
rollback;
