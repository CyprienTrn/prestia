-- Connexion avec Google : choix du profil (pro ou client) au premier retour, une seule fois.
begin;
\ir outils/initialiser.psql
select no_plan();

-- Supabase range le fournisseur d'inscription dans raw_app_meta_data (absent de la base de test minimale).
alter table auth.users add column if not exists raw_app_meta_data jsonb;

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

-- Compte créé par Google : pas de rôle dans user_metadata, fournisseur « google ».
create or replace function pg_temp.compte_google(p_email text, p_nom text, p_profil boolean default true)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
  values (v_id, p_email, jsonb_build_object('full_name', p_nom, 'name', p_nom, 'email', p_email),
          '{"provider": "google", "providers": ["google"]}'::jsonb);
  if p_profil then
    -- Comme le déclencheur d'inscription du projet : profil client par défaut.
    insert into public.profiles (id, role, full_name) values (v_id, 'client', p_nom);
  end if;
  return v_id;
end;
$$;

insert into t values
  ('cyp', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('lea', tests.creer_compte('lea@client.test', 'client', 'Léa Martin')),
  ('ines', pg_temp.compte_google('ines@gmail.test', 'Inès Moreau')),
  ('noe', pg_temp.compte_google('noe@gmail.test', 'Noé Petit')),
  ('sans_profil', pg_temp.compte_google('sans.profil@gmail.test', 'Ana Lopes', false)),
  ('ancien_pro', pg_temp.compte_google('ancien.pro@gmail.test', 'Rose Blanc'));
update auth.users set raw_app_meta_data = '{"provider": "email", "providers": ["email"]}'::jsonb
  where id in (pg_temp.id('cyp'), pg_temp.id('lea'));
insert into t values ('pro_ancien', tests.creer_pro(pg_temp.id('ancien_pro'), 'atelier-rose', 'Atelier Rose'));

-- ------------------------------------------------------------------
-- Qui doit choisir ?
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('cyp'));
select is(mon_inscription(), '{"role": "pro", "a_choisir": false}'::jsonb, 'inscription par e-mail en pro : rien à choisir');

select tests.connecter(pg_temp.id('lea'));
select is(mon_inscription(), '{"role": "client", "a_choisir": false}'::jsonb, 'inscription par e-mail en client : rien à choisir');

select tests.connecter(pg_temp.id('ines'));
select is(mon_inscription(), '{"role": "client", "a_choisir": true}'::jsonb, 'nouveau compte Google : le profil reste à choisir');

select tests.connecter(pg_temp.id('ancien_pro'));
select is(mon_inscription() ->> 'a_choisir', 'false', 'compte Google qui a déjà une fiche pro : rien à demander');

select tests.connecter(pg_temp.id('sans_profil'));
select is(mon_inscription(), '{"role": "client", "a_choisir": true}'::jsonb, 'compte Google sans profil encore créé : à choisir');

-- ------------------------------------------------------------------
-- Choix enregistré, une seule fois
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('ines'));
select is(choisir_mon_role('pro'), '{"role": "pro", "a_choisir": false}'::jsonb, 'Inès choisit pro');
select tests.admin();
select is((select role from profiles where id = pg_temp.id('ines')), 'pro', 'le profil passe en pro');
select isnt((select role_choisi_le from profiles where id = pg_temp.id('ines')), null, 'la date du choix est notée');
select is((select full_name from profiles where id = pg_temp.id('ines')), 'Inès Moreau', 'le nom donné par Google est gardé');
select is((select raw_user_meta_data ->> 'role' from auth.users where id = pg_temp.id('ines')), 'pro',
  'le rôle est recopié dans user_metadata, comme à l''inscription par e-mail');
select is((select raw_user_meta_data ->> 'full_name' from auth.users where id = pg_temp.id('ines')), 'Inès Moreau',
  'les autres informations de Google sont conservées');

select tests.connecter(pg_temp.id('ines'));
select is(mon_inscription(), '{"role": "pro", "a_choisir": false}'::jsonb, 'après le choix : plus rien à demander');
select throws_ok($$ select choisir_mon_role('client') $$, 'P0001', 'deja_choisi', 'le choix ne se refait pas');

select tests.connecter(pg_temp.id('noe'));
select is(choisir_mon_role('client') ->> 'role', 'client', 'Noé choisit client');
select throws_ok($$ select choisir_mon_role('pro') $$, 'P0001', 'deja_choisi', 'un client Google ne devient pas pro ensuite');
select tests.admin();
select is((select role from profiles where id = pg_temp.id('noe')), 'client', 'Noé reste client');
select is((select raw_user_meta_data ->> 'role' from auth.users where id = pg_temp.id('noe')), 'cliente',
  'user_metadata reçoit « cliente », comme à l''inscription par e-mail');

select tests.connecter(pg_temp.id('sans_profil'));
select is(choisir_mon_role('pro') ->> 'role', 'pro', 'sans profil : le choix le crée');
select tests.admin();
select is((select role || ' / ' || full_name from profiles where id = pg_temp.id('sans_profil')), 'pro / Ana Lopes',
  'profil créé en pro, avec le nom donné par Google');

-- ------------------------------------------------------------------
-- Refus
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('lea'));
select throws_ok($$ select choisir_mon_role('pro') $$, 'P0001', 'deja_choisi', 'un client inscrit par e-mail ne passe pas pro par ce biais');
select tests.admin();
select is((select role from profiles where id = pg_temp.id('lea')), 'client', 'Léa reste cliente');

select tests.connecter(pg_temp.id('ancien_pro'));
select throws_ok($$ select choisir_mon_role('client') $$, 'P0001', 'deja_choisi', 'une fiche pro existante ferme le choix');

select tests.connecter(pg_temp.id('cyp'));
select throws_ok($$ select choisir_mon_role('admin') $$, 'P0001', 'role_invalide', 'seuls pro et client existent');
select throws_ok($$ select choisir_mon_role(null) $$, 'P0001', 'role_invalide', 'un rôle est obligatoire');

select tests.anonyme();
select throws_ok($$ select mon_inscription() $$, '42501', null, 'un visiteur ne lit rien');
select throws_ok($$ select choisir_mon_role('pro') $$, '42501', null, 'un visiteur ne choisit rien');

select tests.connecter(pg_temp.id('cyp'));
select throws_ok($$ select inscription_a_choisir(gen_random_uuid()) $$, '42501', null, 'la règle interne n''est pas appelable depuis l''application');

-- La date du choix ne se change pas depuis l'application.
select tests.connecter(pg_temp.id('noe'));
update profiles set role_choisi_le = null where id = auth.uid();
select tests.admin();
select isnt((select role_choisi_le from profiles where id = pg_temp.id('noe')), null, 'effacer la date du choix depuis l''application : sans effet');

-- ------------------------------------------------------------------
-- Base sans métadonnées d'application : comportement d'avant, rien à choisir
-- ------------------------------------------------------------------
insert into t values ('autre', pg_temp.compte_google('autre@gmail.test', 'Lou Martin'));
alter table auth.users drop column raw_app_meta_data;
select tests.connecter(pg_temp.id('autre'));
select is(mon_inscription() ->> 'a_choisir', 'false', 'sans raw_app_meta_data : pas de choix demandé');

select * from finish();
rollback;
