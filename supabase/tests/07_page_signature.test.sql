-- Formules et page Signature : brouillon libre, publication réservée, affichage conditionné à la formule.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('autre_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio')),
  ('client', tests.creer_compte('lea@exemple.test', 'client', 'Léa Martin'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'autre', tests.creer_pro(pg_temp.id('autre_user'), 'studio-zoe', 'Studio Zoé');

-- ------------------------------------------------------------------
-- Formule : Essentiel par défaut, jamais modifiable depuis l'application
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('pro_user'));
select is(ma_formule() ->> 'formule', 'essentiel', 'sans abonnement : formule Essentiel');
select throws_ok(
  $$ insert into abonnements (pro_id, formule) values (pg_temp.id('pro'), 'signature') $$,
  '42501', null, 'un pro ne s''attribue pas la formule Signature'
);
select throws_ok($$ select formule_active(pg_temp.id('pro')) $$, '42501', null, 'formule_active est interne');

-- ------------------------------------------------------------------
-- Brouillon : libre, même en Essentiel (essai)
-- ------------------------------------------------------------------

select lives_ok(
  $$ insert into pages_signature (pro_id, brouillon) values (pg_temp.id('pro'), '{"version": 1, "entete": {"titre": "Mon atelier"}}') $$,
  'le pro crée son brouillon'
);
select lives_ok(
  $$ update pages_signature set brouillon = '{"version": 1, "entete": {"titre": "Atelier lumière"}}', maj_at = now() where pro_id = pg_temp.id('pro') $$,
  'et le modifie'
);
select throws_ok(
  $$ update pages_signature set publie = brouillon where pro_id = pg_temp.id('pro') $$,
  '42501', null, 'il ne publie pas en écrivant directement la version publiée'
);
select throws_ok(
  $$ insert into pages_signature (pro_id, brouillon) values (pg_temp.id('autre'), '{}') $$,
  '42501', null, 'ni ne crée le brouillon d''un autre pro'
);
select throws_ok(
  $$ update pages_signature set brouillon = '[]' where pro_id = pg_temp.id('pro') $$,
  '23514', null, 'le brouillon est un objet JSON'
);

-- ------------------------------------------------------------------
-- Publication : réservée à Signature
-- ------------------------------------------------------------------

select throws_ok($$ select publier_page_signature() $$, 'P0001', 'formule_signature_requise', 'en Essentiel, la publication est refusée');

select tests.admin();
insert into abonnements (pro_id, formule) values (pg_temp.id('pro'), 'signature');

select tests.connecter(pg_temp.id('pro_user'));
select is(ma_formule() ->> 'formule', 'signature', 'formule Signature active');
select lives_ok($$ select publier_page_signature() $$, 'en Signature, le pro publie');

select tests.anonyme();
select is(
  page_signature_publique(pg_temp.id('pro')) -> 'entete' ->> 'titre',
  'Atelier lumière',
  'les visiteurs voient la version publiée'
);

-- Le brouillon continue sa vie sans toucher la page en ligne.
select tests.connecter(pg_temp.id('pro_user'));
update pages_signature set brouillon = '{"version": 1, "entete": {"titre": "Essai en cours"}}' where pro_id = pg_temp.id('pro');
select tests.anonyme();
select is(page_signature_publique(pg_temp.id('pro')) -> 'entete' ->> 'titre', 'Atelier lumière', 'le brouillon n''est pas en ligne avant publication');

-- ------------------------------------------------------------------
-- Fin de la formule : retour au mode simple, réglages conservés
-- ------------------------------------------------------------------

select tests.admin();
update abonnements set jusqua = now() - interval '1 minute' where pro_id = pg_temp.id('pro');
select tests.anonyme();
select is(page_signature_publique(pg_temp.id('pro')), null, 'formule échue : la page repasse en mode simple');
select tests.admin();
select isnt((select publie from pages_signature where pro_id = pg_temp.id('pro')), null, 'la version publiée est conservée');

update abonnements set jusqua = null where pro_id = pg_temp.id('pro');
select tests.anonyme();
select is(page_signature_publique(pg_temp.id('pro')) -> 'entete' ->> 'titre', 'Atelier lumière', 'réabonné : la page revient telle quelle');

select tests.admin();
update abonnements set formule = 'essentiel' where pro_id = pg_temp.id('pro');
select tests.anonyme();
select is(page_signature_publique(pg_temp.id('pro')), null, 'repassé en Essentiel : mode simple');

-- Retirer la publication est toujours possible.
select tests.admin();
update abonnements set formule = 'signature' where pro_id = pg_temp.id('pro');
select tests.connecter(pg_temp.id('pro_user'));
select lives_ok($$ select retirer_page_signature() $$, 'le pro retire sa publication');
select tests.anonyme();
select is(page_signature_publique(pg_temp.id('pro')), null, 'publication retirée');

-- ------------------------------------------------------------------
-- Confidentialité
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('autre_user'));
select is_empty($$ select * from pages_signature where pro_id = pg_temp.id('pro') $$, 'un autre pro ne lit pas le brouillon');
select is_empty($$ select * from abonnements where pro_id = pg_temp.id('pro') $$, 'ni la formule');
select throws_ok($$ select publier_page_signature() $$, 'P0001', 'formule_signature_requise', 'ni ne publie (il est en Essentiel)');

select tests.anonyme();
select throws_ok($$ select * from pages_signature $$, '42501', null, 'un visiteur ne lit pas les brouillons');

-- ------------------------------------------------------------------
-- Demandes d'activation
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('autre_user'));
select lives_ok($$ select demander_formule('signature', 'Je voudrais personnaliser ma page') $$, 'un pro demande Signature');
select lives_ok($$ select demander_formule('signature', 'Encore') $$, 'redemander le même jour ne fait rien de plus');
select tests.admin();
select is((select count(*)::int from demandes_formule where pro_id = pg_temp.id('autre')), 1, 'une seule demande par jour');

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select demander_formule('signature', '') $$, 'P0001', 'formule_deja_active', 'inutile de demander une formule déjà active');

select tests.connecter(pg_temp.id('client'));
select throws_ok($$ select demander_formule('signature', '') $$, 'P0001', 'pro_introuvable', 'un client ne demande pas de formule');
select is(ma_formule(), null, 'un client n''a pas de formule');

select * from finish();
rollback;
