-- Profils : chacun lit et modifie sa propre ligne, sans pouvoir changer de rôle.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('lea', tests.creer_compte('lea@exemple.test', 'client', 'Léa Martin')),
  ('zoe', tests.creer_compte('zoe@exemple.test', 'client', 'Zoé Bernard')),
  ('pro', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand'));

-- ------------------------------------------------------------------
-- Lecture et modification de sa propre ligne
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
select results_eq(
  $$ select full_name, role from profiles where id = pg_temp.id('lea') $$,
  $$ values ('Léa Martin'::text, 'client'::text) $$,
  'on lit son propre profil'
);

select results_eq(
  $$ update profiles set avatar_path = 'comptes/lea/photo.jpg', full_name = 'Léa M.' where id = pg_temp.id('lea') returning avatar_path, full_name $$,
  $$ values ('comptes/lea/photo.jpg'::text, 'Léa M.'::text) $$,
  'on enregistre sa photo et son nom'
);

select is_empty(
  $$ update profiles set avatar_path = 'piratage.jpg' where id = pg_temp.id('zoe') returning id $$,
  'on ne modifie pas le profil d''un autre'
);
select tests.admin();
select is((select avatar_path from profiles where id = pg_temp.id('zoe')), null, 'le profil de l''autre est intact');

-- ------------------------------------------------------------------
-- Le rôle est protégé
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
update profiles set role = 'pro' where id = pg_temp.id('lea');
select tests.admin();
select is((select role from profiles where id = pg_temp.id('lea')), 'client', 'un client ne peut pas se déclarer pro');

select tests.connecter(pg_temp.id('pro'));
update profiles set role = 'client', full_name = 'Cyp' where id = pg_temp.id('pro');
select tests.admin();
select results_eq(
  $$ select role, full_name from profiles where id = pg_temp.id('pro') $$,
  $$ values ('pro'::text, 'Cyp'::text) $$,
  'un pro garde son rôle, le reste est enregistré'
);

-- L'administrateur (tableau de bord, fonctions du serveur) peut toujours changer un rôle.
update profiles set role = 'pro' where id = pg_temp.id('zoe');
select is((select role from profiles where id = pg_temp.id('zoe')), 'pro', 'l''administrateur change un rôle');
update profiles set role = 'client' where id = pg_temp.id('zoe');

-- ------------------------------------------------------------------
-- Création de son profil s'il manque
-- ------------------------------------------------------------------

insert into auth.users (id, email) values ('99999999-9999-4999-8999-999999999999', 'sans.profil@exemple.test');
delete from profiles where id = '99999999-9999-4999-8999-999999999999';

select tests.connecter('99999999-9999-4999-8999-999999999999');
select is_empty($$ update profiles set avatar_path = 'x.jpg' where id = auth.uid() returning id $$, 'sans profil, la modification ne touche aucune ligne');
select lives_ok(
  $$ insert into profiles (id, role, full_name, avatar_path) values (auth.uid(), 'pro', 'Nouveau', 'comptes/nouveau.jpg') $$,
  'on crée son propre profil'
);
select tests.admin();
select results_eq(
  $$ select role, avatar_path from profiles where id = '99999999-9999-4999-8999-999999999999' $$,
  $$ values ('client'::text, 'comptes/nouveau.jpg'::text) $$,
  'le rôle choisi à la création vient de l''inscription, pas de la requête'
);

-- Inscrit comme pro : le profil créé est bien pro.
insert into auth.users (id, email) values ('88888888-8888-4888-8888-888888888888', 'nouveau.pro@atelier.test');
delete from profiles where id = '88888888-8888-4888-8888-888888888888';
select tests.connecter('88888888-8888-4888-8888-888888888888');
select ok(
  set_config(
    'request.jwt.claims',
    json_build_object('sub', '88888888-8888-4888-8888-888888888888', 'role', 'authenticated', 'user_metadata', json_build_object('role', 'pro'))::text,
    true
  ) is not null,
  'session d''un compte inscrit comme pro'
);
insert into profiles (id, full_name) values (auth.uid(), 'Nouveau pro');
select tests.admin();
select is((select role from profiles where id = '88888888-8888-4888-8888-888888888888'), 'pro', 'inscrit comme pro : profil pro');

select tests.connecter(pg_temp.id('lea'));
select throws_ok(
  $$ insert into profiles (id, full_name) values (pg_temp.id('zoe'), 'Usurpation') $$,
  '42501', null, 'on ne crée pas le profil de quelqu''un d''autre'
);

select tests.anonyme();
select is_empty($$ update profiles set full_name = 'Visiteur' returning id $$, 'un visiteur ne modifie aucun profil');

select * from finish();
rollback;
