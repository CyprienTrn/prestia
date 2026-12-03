-- Support client : demandes, fil d'échange, e-mails, limites et droits.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

insert into t values
  ('cyp', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('lea', tests.creer_compte('lea@client.test', 'client', 'Léa Martin'));

select tests.admin();
update support_reglages set email_equipe = 'equipe@prestia.test', email_public = 'aide@prestia.test';
delete from emails where type like 'support_%';

-- ------------------------------------------------------------------
-- Coordonnées
-- ------------------------------------------------------------------
select tests.anonyme();
select is(support_coordonnees(), '{"email": "aide@prestia.test", "delai": "sous 2 jours ouvrés"}'::jsonb, 'un visiteur voit l''adresse du support et le délai');

-- ------------------------------------------------------------------
-- Demande d'un pro connecté
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp'));
select support_envoyer('probleme', 'agenda', '  Le créneau   ne s''affiche pas ', 'Mon créneau de 10 h n''apparaît pas dans l''agenda.',
  'pirate@ailleurs.test', null, '/espace/agenda', 'Mozilla/5.0') ->> 'id' as demande \gset
select tests.admin();
select is((select email || ' | ' || nom || ' | ' || profil || ' | ' || sujet || ' | ' || page || ' | ' || statut from demandes_support where id = :'demande'),
  'cyp@atelier.test | Cyp Durand | pro | Le créneau ne s''affiche pas | /espace/agenda | nouvelle',
  'adresse et nom du compte (jamais ceux saisis), profil pro, sujet nettoyé, page notée');
select ok((select numero from demandes_support where id = :'demande') >= 1001, 'un numéro à communiquer');
select is((select array_agg(type || ' → ' || destinataire order by type) from emails where type like 'support_%'),
  array['support_accuse → cyp@atelier.test', 'support_equipe → equipe@prestia.test'], 'accusé de réception et alerte à l''équipe');
select is((select donnees ->> 'copie' from emails where type = 'support_accuse'), 'true', 'avec un compte : l''accusé recopie la demande');
select is((select donnees #>> '{demande,sujet}' from emails where type = 'support_equipe'), 'Le créneau ne s''affiche pas', 'l''équipe reçoit la demande');

-- Préférences d'e-mails coupées : le support écrit quand même.
insert into emails_preferences (email, choix) values ('lea@client.test', '{"tous": false}'::jsonb)
  on conflict (email) do update set choix = excluded.choix;
select ok(email_autorise('lea@client.test', 'support_reponse'), 'le support répond même si tous les e-mails sont coupés');
select ok(not email_autorise('lea@client.test', 'client_rappel'), 'les autres e-mails restent coupés');

-- ------------------------------------------------------------------
-- Suivi par la personne
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp'));
select is(jsonb_array_length(mes_demandes_support()), 1, 'Cyp voit sa demande');
select is(mes_demandes_support() -> 0 ->> 'non_lue', 'false', 'pas encore de réponse');

select tests.connecter(pg_temp.id('lea'));
select is(mes_demandes_support(), '[]'::jsonb, 'Léa ne voit pas les demandes de Cyp');
select is(demande_support(:'demande'), null, 'ni leur détail');
select throws_ok(format('select support_relancer(%L, %L)', :'demande', 'Moi aussi'), 'P0001', 'demande_introuvable', 'ni ne peut y écrire');
select throws_ok(format('select support_resoudre(%L)', :'demande'), 'P0001', 'demande_introuvable', 'ni la clore');

-- ------------------------------------------------------------------
-- Réponse de l'équipe
-- ------------------------------------------------------------------
select tests.admin();
select is(support_repondre_equipe((select numero from demandes_support where id = :'demande'), 'Bonjour, c''est corrigé.') ->> 'statut', 'repondue', 'l''équipe répond');
select is((select destinataire || ' | ' || (donnees ->> 'reponse') from emails where type = 'support_reponse'), 'cyp@atelier.test | Bonjour, c''est corrigé.', 'la réponse part par e-mail');
select throws_ok($$ select support_repondre_equipe(999999, 'x y') $$, 'P0001', 'demande_introuvable', 'numéro inconnu');
select throws_ok(format('select support_repondre_equipe(%s, %L, %L)', (select numero from demandes_support where id = :'demande'), 'ok', 'fermee'), 'P0001', 'statut_invalide', 'statut connu uniquement');

select tests.connecter(pg_temp.id('cyp'));
select is(mes_demandes_support() -> 0 ->> 'non_lue', 'true', 'réponse non lue signalée');
select is(mes_demandes_support() -> 0 ->> 'reponses', '1', 'une réponse');
select is(demande_support(:'demande') -> 'messages' -> 0 ->> 'auteur', 'equipe', 'le fil contient la réponse');
select is(mes_demandes_support() -> 0 ->> 'non_lue', 'false', 'ouvrir la demande marque la réponse comme lue');

select lives_ok(format('select support_relancer(%L, %L)', :'demande', 'Merci, et pour le créneau de 11 h ?'), 'Cyp précise sa demande');
select is(demande_support(:'demande') ->> 'statut', 'en_cours', 'la demande repart en cours');
select tests.admin();
select is((select donnees ->> 'relance' from emails where type = 'support_equipe' and donnees ? 'relance'), 'Merci, et pour le créneau de 11 h ?', 'l''équipe est prévenue de la relance');
select tests.connecter(pg_temp.id('cyp'));
select lives_ok(format('select support_resoudre(%L)', :'demande'), 'Cyp clôt la demande');
select is(demande_support(:'demande') ->> 'statut', 'resolue', 'demande résolue');

-- ------------------------------------------------------------------
-- Visiteur sans compte
-- ------------------------------------------------------------------
select tests.anonyme();
select is((support_envoyer('question', 'reservation', 'Annuler un rendez-vous', 'Comment annuler mon rendez-vous de demain ?', ' Zoe@Exemple.TEST ', 'Zoé') ->> 'email'),
  'zoe@exemple.test', 'un visiteur écrit avec son adresse');
select tests.admin();
select is((select profil || ' | ' || nom from demandes_support where email = 'zoe@exemple.test'), 'visiteur | Zoé', 'profil visiteur');
select is((select donnees ->> 'copie' from emails where type = 'support_accuse' and destinataire = 'zoe@exemple.test'), 'false',
  'sans compte : l''accusé ne recopie pas le texte (pas de relais d''e-mails indésirables)');

select tests.anonyme();
select throws_ok($$ select support_envoyer('question', 'autre', 'Sujet', 'Un message assez long.', 'pas-une-adresse') $$, 'P0001', 'email_invalide', 'adresse obligatoire et valide');
select throws_ok($$ select support_envoyer('question', 'autre', 'Sujet', 'Un message assez long.', 'a@b.test', null, null, null, 'http://spam') $$, 'P0001', 'demande_refusee', 'champ piège rempli : refusé');
select throws_ok($$ select mes_demandes_support() $$, '42501', null, 'un visiteur n''a pas de suivi');
select throws_ok($$ select support_repondre_equipe(1001, 'x y') $$, '42501', null, 'ni ne répond au nom de l''équipe');

-- ------------------------------------------------------------------
-- Contrôles et limites
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('lea'));
select throws_ok($$ select support_envoyer('plainte', 'autre', 'Sujet', 'Un message assez long.') $$, 'P0001', 'type_invalide', 'type connu');
select throws_ok($$ select support_envoyer('question', 'cuisine', 'Sujet', 'Un message assez long.') $$, 'P0001', 'theme_invalide', 'thème connu');
select throws_ok($$ select support_envoyer('question', 'autre', 'ab', 'Un message assez long.') $$, 'P0001', 'sujet_invalide', 'sujet de 3 caractères au moins');
select throws_ok($$ select support_envoyer('question', 'autre', 'Sujet', 'Court') $$, 'P0001', 'message_trop_court', 'message de 10 caractères au moins');
select throws_ok(format('select support_envoyer(%L, %L, %L, %L)', 'question', 'autre', 'Sujet', repeat('a', 4001)), 'P0001', 'message_trop_long', 'message de 4000 caractères au plus');
select lives_ok($$ select support_envoyer('idee', 'page', 'Une idée', 'Pouvoir ajouter une vidéo à ma page.') from generate_series(1, 5) $$, 'cinq demandes dans l''heure');
select throws_ok($$ select support_envoyer('idee', 'page', 'Encore une', 'Une sixième demande dans l''heure.') $$, 'P0001', 'trop_de_demandes', 'au-delà de 5 par heure : freiné');

select throws_ok($$ select * from demandes_support $$, '42501', null, 'table des demandes illisible directement');
select throws_ok($$ select * from support_reglages $$, '42501', null, 'réglages illisibles directement');

select tests.admin();
select * from finish();
rollback;
