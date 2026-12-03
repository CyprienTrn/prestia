-- E-mails : ce qui part, quand, à qui, et ce qui ne part pas (anti-spam, préférences, revérification).
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
-- E-mails d'un rendez-vous, par type.
create or replace function pg_temp.emails(p_rdv uuid, p_type text, p_statut text default 'en_attente')
returns bigint language sql as $$
  select count(*) from public.emails where rendez_vous_id = p_rdv and type = p_type and statut = p_statut
$$;
-- Agir comme une personne connectée sans changer de rôle (pour modifier un rendez-vous « en tant que » client).
create or replace function pg_temp.agir_comme(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  select set_config('request.jwt.claims', case when p_user is null then '' else json_build_object('sub', p_user)::text end, true);
$$;
grant execute on all functions in schema pg_temp to public;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('client', tests.creer_compte('lea@client.test', 'client', 'Léa Martin'));
insert into t values ('pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp'));
insert into t values ('pose', tests.creer_prestation(pg_temp.id('pro'), 'Pose complète gel', 5500, 90));

select has_table('public', 'emails', 'file d''attente des e-mails');
select has_table('public', 'emails_preferences', 'préférences par adresse');

-- ------------------------------------------------------------------
-- Réservation en ligne : confirmation, rappel la veille, réservation annoncée au pro
-- ------------------------------------------------------------------
insert into t values ('rdv', tests.creer_rdv(pg_temp.id('pro'), 'Lea@Client.test ', 'Léa Martin', now() + interval '3 days', pg_temp.id('pose'), true));

select is(pg_temp.emails(pg_temp.id('rdv'), 'client_confirmation'), 1::bigint, 'confirmation au client');
select is((select destinataire from emails where rendez_vous_id = pg_temp.id('rdv') and type = 'client_confirmation'),
  'lea@client.test', 'adresse nettoyée (minuscules, sans espace)');
select ok((select programme_pour <= now() from emails where rendez_vous_id = pg_temp.id('rdv') and type = 'client_confirmation'),
  'la confirmation part tout de suite');
select is((select programme_pour from emails where rendez_vous_id = pg_temp.id('rdv') and type = 'client_rappel'),
  now() + interval '2 days', 'rappel 24 h avant le rendez-vous');
select is((select destinataire || ' · ' || cle_groupe from emails where rendez_vous_id = pg_temp.id('rdv') and type = 'pro_reservation'),
  'cyp@atelier.test · resa:' || pg_temp.id('pro'), 'le pro est prévenu, dans un groupe pour regrouper les réservations');
select is((select programme_pour from emails where rendez_vous_id = pg_temp.id('rdv') and type = 'pro_reservation'),
  now() + interval '5 minutes', 'après une fenêtre de 5 minutes');

-- Dernière minute : la confirmation suffit.
insert into t values ('rdv_proche', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() + interval '30 hours', pg_temp.id('pose'), true));
select is(pg_temp.emails(pg_temp.id('rdv_proche'), 'client_confirmation'), 1::bigint, 'réservation à 30 h : confirmation');
select is(pg_temp.emails(pg_temp.id('rdv_proche'), 'client_rappel'), 0::bigint, 'réservation à 30 h : pas de rappel en plus');

insert into t values ('rdv_passe', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() - interval '2 days', pg_temp.id('pose'), false));
select is((select count(*) from emails where rendez_vous_id = pg_temp.id('rdv_passe')), 0::bigint, 'rendez-vous passé (saisi après coup) : aucun e-mail');

insert into t values ('rdv_sans_email', tests.creer_rdv(pg_temp.id('pro'), 'pas-une-adresse', 'Zoé', now() + interval '4 days', pg_temp.id('pose'), false));
select is((select count(*) from emails where rendez_vous_id = pg_temp.id('rdv_sans_email')), 0::bigint, 'adresse invalide : rien en file');

-- ------------------------------------------------------------------
-- Rendez-vous saisi par le pro
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
insert into t values ('rdv_saisi', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() + interval '5 days', pg_temp.id('pose'), false));
select tests.admin();
select is(pg_temp.emails(pg_temp.id('rdv_saisi'), 'client_confirmation'), 1::bigint, 'saisi par le pro : le client reçoit sa confirmation');
select is(pg_temp.emails(pg_temp.id('rdv_saisi'), 'pro_reservation'), 0::bigint, 'le pro n''est pas prévenu de ce qu''il a saisi lui-même');

insert into emails_preferences (email, choix) values ('cyp@atelier.test', '{"client_saisie": false}');
select tests.connecter(pg_temp.id('pro_user'));
insert into t values ('rdv_saisi_sans', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() + interval '6 days', pg_temp.id('pose'), false));
select tests.admin();
select is((select count(*) from emails where rendez_vous_id = pg_temp.id('rdv_saisi_sans')), 0::bigint,
  'le pro a coupé les confirmations de ses saisies : rien pour le client');
delete from emails_preferences where email = 'cyp@atelier.test';

-- ------------------------------------------------------------------
-- Annulation par le pro
-- ------------------------------------------------------------------
update emails set statut = 'envoye' where rendez_vous_id = pg_temp.id('rdv') and type = 'client_confirmation';
delete from rendez_vous where id = pg_temp.id('rdv');
select is(pg_temp.emails(pg_temp.id('rdv'), 'client_rappel', 'annule'), 1::bigint, 'annulation : le rappel ne partira pas');
select is(pg_temp.emails(pg_temp.id('rdv'), 'pro_reservation', 'annule'), 1::bigint, 'annulation : l''annonce au pro non plus');
select is((select donnees ->> 'nature' from emails where cle_unique = 'annulation:' || pg_temp.id('rdv')), 'annule',
  'le client est prévenu de l''annulation');
select ok((select donnees #>> '{rendez_vous,prestation_nom}' = 'Pose complète gel' from emails where cle_unique = 'annulation:' || pg_temp.id('rdv')),
  'avec le détail du rendez-vous supprimé');

-- Annulé avant que la confirmation parte : le client n'a rien su, rien à lui dire.
delete from rendez_vous where id = pg_temp.id('rdv_proche');
select is(pg_temp.emails(pg_temp.id('rdv_proche'), 'client_confirmation', 'annule'), 1::bigint, 'confirmation pas encore partie : annulée');
select is((select count(*) from emails where cle_unique = 'annulation:' || pg_temp.id('rdv_proche')), 0::bigint, 'et pas d''e-mail d''annulation');

-- ------------------------------------------------------------------
-- Déplacement par le pro : nouveau rappel, un seul e-mail même après plusieurs changements
-- ------------------------------------------------------------------
insert into t values ('rdv_d', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() + interval '4 days', pg_temp.id('pose'), true));
update emails set statut = 'envoye' where rendez_vous_id = pg_temp.id('rdv_d') and type = 'client_confirmation';

update rendez_vous set debut = now() + interval '6 days', fin = now() + interval '6 days 90 minutes' where id = pg_temp.id('rdv_d');
select is(pg_temp.emails(pg_temp.id('rdv_d'), 'client_rappel', 'annule'), 1::bigint, 'ancien rappel annulé');
select is((select programme_pour from emails where rendez_vous_id = pg_temp.id('rdv_d') and type = 'client_rappel' and statut = 'en_attente'),
  now() + interval '5 days', 'nouveau rappel la veille du nouvel horaire');
select is(pg_temp.emails(pg_temp.id('rdv_d'), 'client_changement'), 1::bigint, 'le client est prévenu du déplacement');

update rendez_vous set debut = now() + interval '7 days', fin = now() + interval '7 days 90 minutes' where id = pg_temp.id('rdv_d');
select is(pg_temp.emails(pg_temp.id('rdv_d'), 'client_changement'), 1::bigint, 'déplacé deux fois : un seul e-mail en attente');
select is((select (donnees ->> 'ancien_debut')::timestamptz from emails where rendez_vous_id = pg_temp.id('rdv_d') and type = 'client_changement' and statut = 'en_attente'),
  now() + interval '4 days', 'qui rappelle l''horaire d''origine');

update rendez_vous set debut = now() + interval '4 days', fin = now() + interval '4 days 90 minutes' where id = pg_temp.id('rdv_d');
select is(pg_temp.emails(pg_temp.id('rdv_d'), 'client_changement'), 0::bigint, 'revenu à l''horaire d''origine avant l''envoi : rien à annoncer');

-- ------------------------------------------------------------------
-- Changement fait par le client : le pro est prévenu, regroupé
-- ------------------------------------------------------------------
select pg_temp.agir_comme(pg_temp.id('client'));
update rendez_vous set debut = now() + interval '8 days', fin = now() + interval '8 days 90 minutes' where id = pg_temp.id('rdv_d');
select pg_temp.agir_comme(null);
select is((select count(*) from emails where type = 'pro_annulation' and cle_groupe = 'annul:' || pg_temp.id('pro')), 1::bigint,
  'déplacement par le client : e-mail au pro, regroupé');
select is(pg_temp.emails(pg_temp.id('rdv_d'), 'client_changement'), 0::bigint, 'et rien au client, qui l''a fait lui-même');

-- ------------------------------------------------------------------
-- Messages : un e-mail seulement s'il reste non lu, au plus un toutes les 12 heures
-- ------------------------------------------------------------------
insert into conversations (pro_id, client_id) values (pg_temp.id('pro'), pg_temp.id('client')) returning id as conversation \gset
insert into messages (conversation_id, auteur_id, contenu) values (:'conversation', pg_temp.id('client'), 'Bonjour, est-ce possible de décaler ?');
insert into messages (conversation_id, auteur_id, contenu) values (:'conversation', pg_temp.id('client'), 'Merci beaucoup');
select is((select count(*) from emails where conversation_id = :'conversation' and type = 'pro_message'), 1::bigint,
  'deux messages : un seul e-mail prévu pour le pro');
select is((select programme_pour from emails where conversation_id = :'conversation' and type = 'pro_message'), now() + interval '30 minutes',
  'envoyé seulement après 30 minutes');

-- ------------------------------------------------------------------
-- Préparation de l'envoi : revérification, regroupement, préférences
-- ------------------------------------------------------------------
-- Une deuxième réservation pour le même pro, pas encore due : elle part avec la première.
insert into t values ('rdv2', tests.creer_rdv(pg_temp.id('pro'), 'zoe@client.test', 'Zoé Bernard', now() + interval '9 days', pg_temp.id('pose'), true));
update emails set programme_pour = now() - interval '1 minute'
where rendez_vous_id in (pg_temp.id('rdv_d'), pg_temp.id('rdv_saisi')) and statut = 'en_attente';
update emails set programme_pour = now() - interval '1 minute' where conversation_id = :'conversation';

create temp table lot on commit drop as select jsonb_array_elements(emails_a_envoyer(50)) as e;
select ok((select count(*) from lot where e ->> 'type' = 'pro_reservation') = 2,
  'les deux réservations du pro partent ensemble, même la plus récente');
select ok((select bool_and(e ->> 'cle_groupe' = 'resa:' || pg_temp.id('pro')) from lot where e ->> 'type' = 'pro_reservation'),
  'avec leur clé de groupe');
select is((select e #>> '{donnees,atelier,nom}' from lot where e ->> 'type' = 'client_confirmation' limit 1), 'Atelier Cyp',
  'chaque e-mail reçoit le nom de l''atelier');
select is((select e #>> '{donnees,rendez_vous,prestation}' from lot where e ->> 'type' = 'client_confirmation' limit 1), 'Pose complète gel',
  'et le rendez-vous à jour');
select ok((select e ->> 'jeton' is not null from lot limit 1), 'et le jeton de son lien « Gérer mes e-mails »');
select is((select jsonb_array_length(e #> '{donnees,messages}') from lot where e ->> 'type' = 'pro_message'), 2,
  'le message non lu arrive avec ses extraits');
select is((select e #>> '{donnees,auteur}' from lot where e ->> 'type' = 'pro_message'), 'Léa Martin', 'et le nom du client');
select ok((select bool_and(statut = 'en_cours' and tentatives = 1) from emails where id in (select (e ->> 'id')::uuid from lot)),
  'les e-mails remis à l''envoi sont réservés');
select is(jsonb_array_length(emails_a_envoyer(50)), 0, 'un second passage ne renvoie pas les mêmes');

-- Message lu entre-temps : rien ne part.
insert into messages (conversation_id, auteur_id, contenu) values (:'conversation', pg_temp.id('pro_user'), 'Oui, bien sûr');
update conversations set lu_client_at = now() + interval '1 second' where id = :'conversation';
update emails set programme_pour = now() - interval '1 minute' where conversation_id = :'conversation' and type = 'client_message';
select is(jsonb_array_length(emails_a_envoyer(50)), 0, 'message déjà lu par le client : pas d''e-mail');
select is((select statut from emails where conversation_id = :'conversation' and type = 'client_message'), 'annule', 'il est annulé');

-- Rendez-vous déplacé après la programmation du rappel : l'ancien rappel ne part pas.
insert into t values ('rdv3', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() + interval '10 days', pg_temp.id('pose'), true));
update emails set programme_pour = now() - interval '1 minute', donnees = jsonb_build_object('debut', now() + interval '11 days')
where rendez_vous_id = pg_temp.id('rdv3') and type = 'client_rappel';
update emails set statut = 'annule' where rendez_vous_id = pg_temp.id('rdv3') and type <> 'client_rappel';
select is(jsonb_array_length(emails_a_envoyer(50)), 0, 'rappel d''un horaire qui n''existe plus : non envoyé');

-- Préférences : un type coupé, ou tout coupé.
insert into t values ('rdv4', tests.creer_rdv(pg_temp.id('pro'), 'lea@client.test', 'Léa Martin', now() + interval '12 days', pg_temp.id('pose'), false));
insert into emails_preferences (email, choix) values ('lea@client.test', '{"client_confirmation": false}')
on conflict (email) do update set choix = excluded.choix;
update emails set programme_pour = now() - interval '1 minute' where rendez_vous_id = pg_temp.id('rdv4');
create temp table lot2 on commit drop as select jsonb_array_elements(emails_a_envoyer(50)) as e;
select is((select count(*) from lot2 where e ->> 'type' = 'client_confirmation'), 0::bigint, 'confirmations coupées par le client : non envoyées');
select is(pg_temp.emails(pg_temp.id('rdv4'), 'client_confirmation', 'ignore'), 1::bigint, 'marquée « ignorée »');
select is((select count(*) from lot2 where e ->> 'type' = 'client_rappel'), 1::bigint, 'le rappel, lui, part');

select ok(email_autorise('lea@client.test', 'client_rappel'), 'rappel autorisé par défaut');
update emails_preferences set choix = '{"tous": false}' where email = 'lea@client.test';
select ok(not email_autorise('lea@client.test', 'client_rappel'), '« ne plus rien recevoir » coupe tout');
select ok(not email_autorise('nouveau@client.test', 'pro_demain'), 'le programme du lendemain est à demander');
select ok(email_autorise('nouveau@client.test', 'client_changement'), 'le reste est actif par défaut');

-- ------------------------------------------------------------------
-- Résultat de l'envoi
-- ------------------------------------------------------------------
select emails_marquer(array(select (e ->> 'id')::uuid from lot2), true);
select ok((select bool_and(statut = 'envoye' and envoye_at is not null) from emails where id in (select (e ->> 'id')::uuid from lot2)),
  'envoi réussi : marqué envoyé');

insert into t values ('rdv5', tests.creer_rdv(pg_temp.id('pro'), 'ines@client.test', 'Inès', now() + interval '13 days', pg_temp.id('pose'), false));
select id as essai from emails where rendez_vous_id = pg_temp.id('rdv5') and type = 'client_confirmation' \gset
update emails set statut = 'en_cours', tentatives = 1 where id = :'essai';
select emails_marquer(array[:'essai'::uuid], false, 'Brevo indisponible');
select ok((select statut = 'en_attente' and programme_pour = now() + interval '10 minutes' and erreur = 'Brevo indisponible' from emails where id = :'essai'),
  'échec : nouvel essai dans 10 minutes');
update emails set statut = 'en_cours', tentatives = 3 where id = :'essai';
select emails_marquer(array[:'essai'::uuid], false, 'Brevo indisponible');
select is((select statut from emails where id = :'essai'), 'echec', 'après 3 essais : abandon');

-- ------------------------------------------------------------------
-- Programme du lendemain (sur demande du pro)
-- ------------------------------------------------------------------
delete from emails where type = 'pro_demain';
insert into t values ('rdv_demain', tests.creer_rdv(pg_temp.id('pro'), 'ines@client.test', 'Inès',
  (((now() at time zone 'Europe/Paris')::date + 1) + time '10:00') at time zone 'Europe/Paris', pg_temp.id('pose'), false));
select emails_preparer_programmes((((now() at time zone 'Europe/Paris')::date) + time '19:00') at time zone 'Europe/Paris');
select is((select count(*) from emails where type = 'pro_demain'), 0::bigint, 'pas demandé : pas de programme');

insert into emails_preferences (email, choix) values ('cyp@atelier.test', '{"pro_demain": true}')
on conflict (email) do update set choix = excluded.choix;
select emails_preparer_programmes((((now() at time zone 'Europe/Paris')::date) + time '10:00') at time zone 'Europe/Paris');
select is((select count(*) from emails where type = 'pro_demain'), 0::bigint, 'avant 18 h : rien encore');
select emails_preparer_programmes((((now() at time zone 'Europe/Paris')::date) + time '19:00') at time zone 'Europe/Paris');
select emails_preparer_programmes((((now() at time zone 'Europe/Paris')::date) + time '20:00') at time zone 'Europe/Paris');
select is((select count(*) from emails where type = 'pro_demain'), 1::bigint, 'demandé : un seul programme par soir');

-- ------------------------------------------------------------------
-- Préférences : par le compte, ou par le lien de l'e-mail
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('client'));
select is(emails_mes_preferences() ->> 'email', 'lea@client.test', 'le client lit ses préférences');
select is(emails_regler_mes_preferences('{"client_rappel": false, "pirate": true, "client_message": "oui"}') -> 'choix',
  '{"client_rappel": false}'::jsonb, 'seuls les choix connus et booléens sont gardés');
select throws_ok($$ select * from emails $$, '42501', null, 'la file n''est pas lisible par les comptes');
select throws_ok($$ select emails_a_envoyer(10) $$, '42501', null, 'l''envoi est réservé au serveur');

select tests.admin();
select jeton as jeton_lea from emails_preferences where email = 'lea@client.test' \gset
select jeton as jeton_pro from emails_preferences where email = 'cyp@atelier.test' \gset
select tests.anonyme();
select is(emails_preferences_par_jeton(:'jeton_lea') ->> 'email', 'l•••@client.test', 'par le lien : adresse masquée');
select is((emails_preferences_par_jeton(:'jeton_lea') ->> 'pro')::boolean, false, 'adresse d''un client');
select is((emails_preferences_par_jeton(:'jeton_pro') ->> 'pro')::boolean, true, 'adresse d''un pro');
select is(emails_regler_par_jeton(:'jeton_lea', '{"tous": false}') -> 'choix', '{"tous": false}'::jsonb, 'désinscription en un clic, sans compte');
select throws_ok(format($$ select emails_regler_par_jeton(%L, '{}') $$, gen_random_uuid()), 'P0001', 'jeton_inconnu', 'jeton inconnu refusé');
select throws_ok($$ select emails_mes_preferences() $$, '42501', null, 'sans compte : pas de préférences « à moi »');
select tests.admin();

select * from finish();
rollback;
