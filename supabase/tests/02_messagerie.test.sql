-- Messagerie : ouverture des conversations, règles d'accès, envoi, lecture, blocage, signalement.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('lea', tests.creer_compte('lea@exemple.test', 'client', 'Léa Martin')),
  ('zoe', tests.creer_compte('zoe@exemple.test', 'client', 'Zoé Bernard'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');

-- ------------------------------------------------------------------
-- Ouverture
-- ------------------------------------------------------------------

select tests.anonyme();
select throws_ok($$ select ouvrir_conversation(pg_temp.id('pro')) $$, null, null, 'un visiteur ne peut pas ouvrir de conversation');

select tests.connecter(pg_temp.id('lea'));
insert into t select 'conv', ouvrir_conversation(pg_temp.id('pro'));
select isnt(pg_temp.id('conv'), null, 'le client ouvre une conversation avec le pro');
select is(ouvrir_conversation(pg_temp.id('pro')), pg_temp.id('conv'), 'rouvrir renvoie la même conversation');
select throws_like($$ select ouvrir_conversation(gen_random_uuid()) $$, '%introuvable%', 'pro inconnu refusé');

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select ouvrir_conversation(pg_temp.id('pro')) $$, 'P0001', 'conversation_avec_soi_meme', 'un pro ne s''écrit pas à lui-même');

-- Côté pro, la conversation n'apparaît qu'au premier message.
select is((select count(*)::int from mes_conversations()), 0, 'conversation vide invisible pour le pro');

-- ------------------------------------------------------------------
-- Envoi et lecture
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
insert into messages (conversation_id, contenu, auteur_id)
values (pg_temp.id('conv'), '   Bonjour, avez-vous   un créneau samedi ?  ', pg_temp.id('zoe'));

select tests.admin();
select is((select auteur_id from messages where conversation_id = pg_temp.id('conv')), pg_temp.id('lea'), 'l''auteur est imposé par le serveur');
select is((select contenu from messages where conversation_id = pg_temp.id('conv')), 'Bonjour, avez-vous   un créneau samedi ?', 'le contenu est nettoyé des espaces en bord');
select is((select dernier_message_apercu from conversations where id = pg_temp.id('conv')), 'Bonjour, avez-vous un créneau samedi ?', 'l''aperçu de la conversation est mis à jour');

select tests.connecter(pg_temp.id('pro_user'));
select results_eq(
  $$ select mon_role, interlocuteur_nom, non_lus from mes_conversations() $$,
  $$ values ('pro'::text, 'Léa Martin'::text, 1) $$,
  'le pro voit la conversation avec un message non lu'
);
select marquer_conversation_lue(pg_temp.id('conv'));
select is((select non_lus from mes_conversations()), 0, 'lu après ouverture');

-- Dans une transaction, now() ne bouge pas : on recule la dernière lecture du client
-- pour simuler le temps écoulé avant la réponse du pro.
select tests.admin();
update conversations set lu_client_at = lu_client_at - interval '1 minute' where id = pg_temp.id('conv');
select tests.connecter(pg_temp.id('pro_user'));
insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Oui, à 10 h.');
select tests.connecter(pg_temp.id('lea'));
select results_eq(
  $$ select interlocuteur_nom, non_lus, dernier_auteur_est_moi from mes_conversations() $$,
  $$ values ('Atelier Cyp'::text, 1, false) $$,
  'le client voit la réponse du pro, non lue'
);
select is((select count(*)::int from messages where conversation_id = pg_temp.id('conv')), 2, 'le client lit tout le fil');

-- ------------------------------------------------------------------
-- Confidentialité
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('zoe'));
select is_empty($$ select * from conversations $$, 'une autre personne ne voit pas la conversation');
select is_empty($$ select * from messages $$, 'ni ses messages');
select is((select count(*)::int from mes_conversations()), 0, 'ni dans sa liste');
select throws_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Intrusion') $$,
  '42501', null,
  'elle ne peut pas y écrire'
);

select tests.connecter(pg_temp.id('lea'));
select throws_ok($$ update conversations set bloquee_par = null $$, '42501', null, 'aucune modification directe des conversations');
select throws_ok($$ update messages set contenu = 'modifié' $$, '42501', null, 'aucune modification directe des messages');
select throws_ok($$ delete from messages $$, '42501', null, 'aucune suppression directe des messages');

select tests.anonyme();
select throws_ok($$ select * from messages $$, '42501', null, 'un visiteur n''a pas accès aux messages');

-- ------------------------------------------------------------------
-- Contenu et limites
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
select throws_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), '    ') $$,
  '23514', null, 'message vide refusé'
);
select throws_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), repeat('a', 2001)) $$,
  '23514', null, 'message de plus de 2 000 caractères refusé'
);
select lives_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), repeat('a', 2000)) $$,
  'message de 2 000 caractères accepté'
);

-- ------------------------------------------------------------------
-- Suppression de ses propres messages
-- ------------------------------------------------------------------

select tests.admin();
insert into t select 'msg_pro', id from messages where auteur_id = pg_temp.id('pro_user') limit 1;
insert into t select 'msg_lea', id from messages where auteur_id = pg_temp.id('lea') order by created_at limit 1;

select tests.connecter(pg_temp.id('lea'));
select throws_ok($$ select supprimer_message(pg_temp.id('msg_pro')) $$, 'P0001', 'message_introuvable', 'on ne supprime pas le message d''un autre');
select lives_ok($$ select supprimer_message(pg_temp.id('msg_lea')) $$, 'on supprime son propre message');
select tests.admin();
select results_eq(
  $$ select contenu, supprime_at is not null from messages where id = pg_temp.id('msg_lea') $$,
  $$ values (''::text, true) $$,
  'le texte est effacé, une trace reste'
);

-- ------------------------------------------------------------------
-- Signalement
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok(
  $$ select signaler_message(pg_temp.id('msg_pro'), 'spam', '', false) $$,
  'P0001', 'signalement_de_soi_meme', 'on ne signale pas son propre message'
);

select tests.connecter(pg_temp.id('lea'));
select lives_ok($$ select signaler_message(pg_temp.id('msg_pro'), 'spam', 'Publicité', false) $$, 'le client signale un message reçu');
select lives_ok($$ select signaler_message(pg_temp.id('msg_pro'), 'spam', 'Encore', false) $$, 'un second signalement du même message est ignoré');
select results_eq(
  $$ select motif, contenu_signale from signalements $$,
  $$ values ('spam'::text, 'Oui, à 10 h.'::text) $$,
  'une copie du message est gardée pour la modération'
);
select throws_ok(
  $$ select signaler_message(pg_temp.id('msg_pro'), 'motif_inconnu', '', false) $$,
  '23514', null, 'motif inconnu refusé'
);

select tests.connecter(pg_temp.id('pro_user'));
select is_empty($$ select * from signalements $$, 'le pro signalé ne voit pas le signalement');

-- ------------------------------------------------------------------
-- Blocage
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
select lives_ok($$ select signaler_message(pg_temp.id('msg_pro'), 'harcelement', '', true) $$, 'signaler peut aussi bloquer');
select results_eq(
  $$ select bloquee, bloquee_par_moi from mes_conversations() $$,
  $$ values (true, true) $$,
  'la conversation est bloquée par le client'
);
select throws_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Encore là ?') $$,
  '42501', null, 'plus personne ne peut écrire : le client'
);

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Et moi ?') $$,
  '42501', null, 'plus personne ne peut écrire : le pro'
);
select results_eq($$ select bloquee, bloquee_par_moi from mes_conversations() $$, $$ values (true, false) $$, 'le pro voit une conversation fermée');
select bloquer_conversation(pg_temp.id('conv'), false);
select is((select bloquee from mes_conversations()), true, 'seule la personne qui a bloqué peut débloquer');

select tests.connecter(pg_temp.id('lea'));
select bloquer_conversation(pg_temp.id('conv'), false);
select is((select bloquee from mes_conversations()), false, 'le client débloque');
select lives_ok($$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv'), 'Merci') $$, 'on peut écrire de nouveau');

select tests.connecter(pg_temp.id('zoe'));
select throws_ok($$ select bloquer_conversation(pg_temp.id('conv'), true) $$, 'P0001', 'conversation_introuvable', 'une autre personne ne peut pas bloquer');

-- ------------------------------------------------------------------
-- Anti-rafale : 20 messages par minute au plus
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('zoe'));
insert into t select 'conv_zoe', ouvrir_conversation(pg_temp.id('pro'));
select lives_ok(
  $$ insert into messages (conversation_id, contenu) select pg_temp.id('conv_zoe'), 'Message ' || n from generate_series(1, 20) n $$,
  '20 messages à la suite passent'
);
select throws_ok(
  $$ insert into messages (conversation_id, contenu) values (pg_temp.id('conv_zoe'), 'Un de trop') $$,
  'P0001', 'trop_de_messages', 'le 21e message de la minute est refusé'
);

select * from finish();
rollback;
