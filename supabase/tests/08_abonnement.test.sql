-- Abonnement : demande de formule avec sa période, demande en attente renvoyée par ma_formule().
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

-- ------------------------------------------------------------------
-- Structure
-- ------------------------------------------------------------------
select has_column('public', 'demandes_formule', 'periode', 'les demandes gardent la période choisie');
select has_function('public', 'demander_formule', array['text', 'text', 'text'], 'demander_formule accepte une période');
select hasnt_function('public', 'demander_formule', array['text', 'text'], 'l''ancienne version à deux paramètres est retirée');

-- ------------------------------------------------------------------
-- Sans demande
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
select is(ma_formule() -> 'demande', 'null'::jsonb, 'pas de demande en attente');

-- ------------------------------------------------------------------
-- Demande annuelle, puis changement d'avis le même jour
-- ------------------------------------------------------------------
select lives_ok($$ select demander_formule('signature', 'Facture au nom de l''atelier', 'annuel') $$, 'demande de Signature à l''année');
select is(ma_formule() #>> '{demande,formule}', 'signature', 'la demande en attente est renvoyée');
select is(ma_formule() #>> '{demande,periode}', 'annuel', 'avec sa période');
select ok((ma_formule() #>> '{demande,le}')::timestamptz is not null, 'et sa date');

select lives_ok($$ select demander_formule('signature', '', 'mensuel') $$, 'le pro préfère finalement le mois');
select tests.admin();
select is((select count(*)::int from demandes_formule where pro_id = pg_temp.id('pro')), 1, 'toujours une seule demande');
select is((select periode from demandes_formule where pro_id = pg_temp.id('pro')), 'mensuel', 'la période est mise à jour');
select is((select message from demandes_formule where pro_id = pg_temp.id('pro')), 'Facture au nom de l''atelier', 'un message vide ne remplace pas le précédent');

-- Les appels sans période (ancienne version de l'application) restent valides.
select tests.connecter(pg_temp.id('autre_user'));
select lives_ok($$ select demander_formule('signature', 'Bonjour') $$, 'demande sans période');
select tests.admin();
select is((select periode from demandes_formule where pro_id = pg_temp.id('autre')), 'mensuel', 'mensuelle par défaut');

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select demander_formule('signature', '', 'hebdo') $$, 'P0001', 'periode_invalide', 'période inconnue refusée');
select throws_ok($$ insert into demandes_formule (pro_id, formule, periode) values (pg_temp.id('pro'), 'signature', 'annuel') $$, '42501', null, 'un pro n''écrit pas directement ses demandes');

-- Chacun ne voit que sa propre demande.
select is(ma_formule() #>> '{demande,periode}', 'mensuel', 'le pro voit sa demande');
select is((select count(*)::int from demandes_formule), 1, 'et pas celle des autres');

-- ------------------------------------------------------------------
-- Demande traitée, puis formule activée
-- ------------------------------------------------------------------
select tests.admin();
update demandes_formule set traitee = true where pro_id = pg_temp.id('pro');
select tests.connecter(pg_temp.id('pro_user'));
select is(ma_formule() -> 'demande', 'null'::jsonb, 'une demande traitée n''est plus en attente');

select tests.admin();
update demandes_formule set traitee = false where pro_id = pg_temp.id('pro');
insert into abonnements (pro_id, formule) values (pg_temp.id('pro'), 'signature');
select tests.connecter(pg_temp.id('pro_user'));
select is(ma_formule() ->> 'formule', 'signature', 'formule activée');
select is(ma_formule() -> 'demande', 'null'::jsonb, 'la demande de la formule déjà active n''est plus affichée');

select tests.anonyme();
select throws_ok($$ select demander_formule('signature', '', 'annuel') $$, '42501', null, 'un visiteur ne demande rien');

select * from finish();
rollback;
