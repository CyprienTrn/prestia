-- Studio : compte Instagram des clientes, modèles enregistrés (droits, limites, contrôles).
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

insert into t values
  ('cyp_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('zoe_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio'));
insert into t select 'cyp', tests.creer_pro(pg_temp.id('cyp_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'zoe', tests.creer_pro(pg_temp.id('zoe_user'), 'studio-zoe', 'Studio Zoé');
insert into t select 'lea', tests.creer_fiche_client(pg_temp.id('cyp'), 'Léa', 'Martin', 'lea@client.test');

-- ------------------------------------------------------------------
-- Compte Instagram d'une cliente
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp_user'));
select lives_ok($$ update clientes set instagram = 'lea.nails_' where id = pg_temp.id('lea') $$, 'Cyp note le compte de sa cliente');
select is((select instagram from clientes where id = pg_temp.id('lea')), 'lea.nails_', 'compte enregistré');
select throws_ok($$ update clientes set instagram = '@lea nails' where id = pg_temp.id('lea') $$, '23514', null, 'sans @ ni espace');
select throws_ok($$ update clientes set instagram = repeat('a', 31) where id = pg_temp.id('lea') $$, '23514', null, '30 caractères au plus');
select lives_ok($$ update clientes set instagram = null where id = pg_temp.id('lea') $$, 'le compte peut être retiré');

-- ------------------------------------------------------------------
-- Modèles
-- ------------------------------------------------------------------
select lives_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('cyp'), '  Carte de Noël ', 'carte', '{"format": "post"}') $$, 'Cyp enregistre un modèle');
select is((select nom from studio_modeles where pro_id = pg_temp.id('cyp')), 'Carte de Noël', 'nom nettoyé');
select throws_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('cyp'), 'X', 'affiche', '{}') $$, '23514', null, 'type connu uniquement');
select throws_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('cyp'), ' ', 'carte', '{}') $$, '23514', null, 'nom obligatoire');
select throws_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('cyp'), 'X', 'carte', '[]') $$, '23514', null, 'document : un objet');
select throws_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('zoe'), 'Intrus', 'carte', '{}') $$, '42501', null, 'pas de modèle au nom d''un autre pro');

select lives_ok($$ update studio_modeles set nom = 'Carte d''hiver', pro_id = pg_temp.id('zoe') where pro_id = pg_temp.id('cyp') $$, 'Cyp renomme son modèle');
select tests.admin();
select is((select pro_id from studio_modeles where nom = 'Carte d''hiver'), pg_temp.id('cyp'), 'le modèle ne change jamais de propriétaire');

select tests.connecter(pg_temp.id('zoe_user'));
select is((select count(*)::int from studio_modeles), 0, 'Zoé ne voit pas les modèles de Cyp');
select is((select count(*)::int from clientes where id = pg_temp.id('lea')), 0, 'ni ses clientes');
update studio_modeles set nom = 'Volé';
delete from studio_modeles;
select tests.admin();
select is((select nom from studio_modeles where pro_id = pg_temp.id('cyp')), 'Carte d''hiver', 'ni ne peut les modifier ou les supprimer');

select tests.anonyme();
select throws_ok($$ select * from studio_modeles $$, '42501', null, 'fermé aux visiteurs');

-- Limite : 40 modèles.
select tests.admin();
insert into studio_modeles (pro_id, nom, type, document) select pg_temp.id('cyp'), 'Modèle ' || n, 'photo', '{}' from generate_series(1, 39) n;
select tests.connecter(pg_temp.id('cyp_user'));
select throws_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('cyp'), 'Un de trop', 'photo', '{}') $$, 'P0001', 'trop_de_modeles', '40 modèles au plus');
select lives_ok($$ delete from studio_modeles where nom = 'Modèle 1' $$, 'Cyp supprime un modèle');
select lives_ok($$ insert into studio_modeles (pro_id, nom, type, document) values (pg_temp.id('cyp'), 'À la place', 'photo', '{}') $$, 'puis peut en enregistrer un autre');

select * from finish();
rollback;
