-- Rôle des comptes pro : repris de l'inscription à la création du profil, et corrigé pour les profils existants.
begin;
\ir outils/initialiser.psql
select no_plan();

-- Comptes créés comme le ferait l'inscription : métadonnées dans auth.users, profil créé côté serveur.
create or replace function pg_temp.compte(p_id uuid, p_email text, p_role_inscription text)
returns uuid language plpgsql as $$
begin
  if tests.colonne('auth.users', 'raw_user_meta_data') then
    execute 'insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)'
      using p_id, p_email, jsonb_build_object('role', p_role_inscription);
  else
    insert into auth.users (id, email) values (p_id, p_email);
  end if;
  delete from public.profiles where id = p_id; -- au cas où un déclencheur du projet l'aurait déjà créé
  return p_id;
end;
$$;

create temp table comptes on commit drop as
select pg_temp.compte('a0000000-0000-4000-8000-000000000001', 'pro.sans.role@atelier.test', 'pro') union all
select pg_temp.compte('a0000000-0000-4000-8000-000000000002', 'pro.role.client@atelier.test', 'pro') union all
select pg_temp.compte('a0000000-0000-4000-8000-000000000003', 'client@exemple.test', 'client');

-- ------------------------------------------------------------------
-- Création du profil côté serveur
-- ------------------------------------------------------------------

insert into profiles (id, full_name) values ('a0000000-0000-4000-8000-000000000001', 'Sans rôle');
select is((select role from profiles where id = 'a0000000-0000-4000-8000-000000000001'), 'pro', 'rôle absent : celui de l''inscription (pro)');

insert into profiles (id, full_name, role) values ('a0000000-0000-4000-8000-000000000002', 'Rôle client', 'client');
select is((select role from profiles where id = 'a0000000-0000-4000-8000-000000000002'), 'pro', 'rôle « client » par défaut : remplacé par celui de l''inscription');

insert into profiles (id, full_name) values ('a0000000-0000-4000-8000-000000000003', 'Client');
select is((select role from profiles where id = 'a0000000-0000-4000-8000-000000000003'), 'client', 'inscrit comme client : reste client');

-- Le serveur (tableau de bord, fonctions) peut toujours changer un rôle ensuite.
update profiles set role = 'client' where id = 'a0000000-0000-4000-8000-000000000001';
select is((select role from profiles where id = 'a0000000-0000-4000-8000-000000000001'), 'client', 'le serveur modifie librement un rôle');

-- ------------------------------------------------------------------
-- Correction des profils existants
-- ------------------------------------------------------------------

-- Profil créé avant cette migration, sans rôle pro, mais avec une fiche pro.
alter table profiles disable trigger profils_proteger_role;
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000004', 'ancien.pro@atelier.test');
insert into profiles (id, full_name, role) values ('a0000000-0000-4000-8000-000000000004', 'Ancien pro', 'client');
alter table profiles enable trigger profils_proteger_role;
select isnt(tests.creer_pro('a0000000-0000-4000-8000-000000000004', 'ancien-pro', 'Ancien Atelier'), null, 'fiche pro de l''ancien compte');

select is(profils_corriger_roles(), 2, 'deux profils corrigés : la fiche pro et l''inscription comme pro');
select results_eq(
  $$ select id::text, role from profiles where id::text like 'a0000000-%' order by id $$,
  $$ values
       ('a0000000-0000-4000-8000-000000000001', 'pro'),
       ('a0000000-0000-4000-8000-000000000002', 'pro'),
       ('a0000000-0000-4000-8000-000000000003', 'client'),
       ('a0000000-0000-4000-8000-000000000004', 'pro') $$,
  'les vrais clients restent clients'
);
select is(profils_corriger_roles(), 0, 'rejouer la correction ne change plus rien');

select tests.connecter('a0000000-0000-4000-8000-000000000003');
select throws_ok($$ select profils_corriger_roles() $$, '42501', null, 'la correction n''est pas appelable depuis l''application');

-- Depuis l'application, le rôle reste protégé.
update profiles set role = 'pro' where id = auth.uid();
select tests.admin();
select is((select role from profiles where id = 'a0000000-0000-4000-8000-000000000003'), 'client', 'un client ne se déclare toujours pas pro');

select * from finish();
rollback;
