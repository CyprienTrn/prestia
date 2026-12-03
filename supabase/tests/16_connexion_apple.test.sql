-- Connexion avec Apple : le nom, absent chez Apple, est saisi avec le choix du profil.
begin;
\ir outils/initialiser.psql
select no_plan();

alter table auth.users add column if not exists raw_app_meta_data jsonb;

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

-- Compte créé par un fournisseur externe, avec ou sans nom, profil client créé par le déclencheur d'inscription.
create or replace function pg_temp.compte_externe(p_fournisseur text, p_email text, p_nom text)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
  values (v_id, p_email,
          case when p_nom is null then jsonb_build_object('email', p_email) else jsonb_build_object('full_name', p_nom, 'email', p_email) end,
          jsonb_build_object('provider', p_fournisseur, 'providers', jsonb_build_array(p_fournisseur)));
  insert into public.profiles (id, role, full_name) values (v_id, 'client', p_nom);
  return v_id;
end;
$$;

insert into t values
  ('zoe', pg_temp.compte_externe('apple', 'x7k2@privaterelay.appleid.com', null)),
  ('max', pg_temp.compte_externe('apple', 'max@icloud.test', null)),
  ('lou', pg_temp.compte_externe('apple', 'lou@icloud.test', null)),
  ('ines', pg_temp.compte_externe('google', 'ines@gmail.test', 'Inès Moreau'));

select has_function('public', 'choisir_mon_role', array['text', 'text'], 'version avec le nom');
select hasnt_function('public', 'choisir_mon_role', array['text'], 'plus de version à un seul paramètre : pas d''appel ambigu');

-- ------------------------------------------------------------------
-- Apple : rien à choisir n'est encore fait, le nom manque
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('zoe'));
select is(mon_inscription(), '{"role": "client", "a_choisir": true}'::jsonb, 'nouveau compte Apple : profil à choisir');

select is(choisir_mon_role('pro', '  Atelier   Zoé  ') ->> 'role', 'pro', 'Zoé choisit pro et donne son nom');
select tests.admin();
select is((select full_name from profiles where id = pg_temp.id('zoe')), 'Atelier Zoé', 'le nom saisi est enregistré, espaces nettoyés');
select is((select raw_user_meta_data ->> 'full_name' from auth.users where id = pg_temp.id('zoe')), 'Atelier Zoé',
  'Apple n''ayant rien donné, le nom saisi est recopié dans user_metadata');
select is((select raw_user_meta_data ->> 'role' from auth.users where id = pg_temp.id('zoe')), 'pro', 'rôle recopié');
select is((select email from auth.users where id = pg_temp.id('zoe')), 'x7k2@privaterelay.appleid.com', 'l''adresse masquée d''Apple est conservée telle quelle');

-- ------------------------------------------------------------------
-- Règles du nom
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('max'));
select throws_ok(format('select choisir_mon_role(%L, %L)', 'client', repeat('a', 81)), 'P0001', 'nom_invalide', 'pas plus de 80 caractères');
select is(mon_inscription() ->> 'a_choisir', 'true', 'un nom refusé n''enregistre pas le choix');
select is(choisir_mon_role('client', '   ') ->> 'role', 'client', 'un nom vide est ignoré');
select tests.admin();
select is((select full_name from profiles where id = pg_temp.id('max')), null, 'sans nom saisi ni donné : le profil reste sans nom');
select is((select raw_user_meta_data ? 'full_name' from auth.users where id = pg_temp.id('max')), false, 'rien d''inventé dans user_metadata');

select tests.connecter(pg_temp.id('lou'));
select is(choisir_mon_role('client') ->> 'role', 'client', 'l''appel sans nom reste possible');

-- ------------------------------------------------------------------
-- Google : le nom donné par Google l'emporte, jamais écrasé
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('ines'));
select is(choisir_mon_role('pro', 'Autre nom') ->> 'role', 'pro', 'Inès choisit pro');
select tests.admin();
select is((select full_name from profiles where id = pg_temp.id('ines')), 'Inès Moreau', 'le nom déjà présent dans le profil est gardé');
select is((select raw_user_meta_data ->> 'full_name' from auth.users where id = pg_temp.id('ines')), 'Inès Moreau', 'ni dans user_metadata');

-- ------------------------------------------------------------------
-- Droits
-- ------------------------------------------------------------------
select tests.anonyme();
select throws_ok($$ select choisir_mon_role('pro', 'Nom') $$, '42501', null, 'un visiteur ne choisit rien');

select tests.connecter(pg_temp.id('zoe'));
select throws_ok($$ select choisir_mon_role('client', 'Zoé') $$, 'P0001', 'deja_choisi', 'le choix ne se refait pas');

select * from finish();
rollback;
