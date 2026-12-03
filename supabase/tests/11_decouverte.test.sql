-- Découverte : chaque compte ne lit et ne modifie que sa propre progression.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;
grant execute on all functions in schema pg_temp to public;

insert into t values
  ('pro', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('autre', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio'));

select has_table('public', 'decouverte', 'table de la découverte');

-- ------------------------------------------------------------------
-- Création et mise à jour de sa progression
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro'));
select lives_ok($$
  insert into decouverte (proposee_at, mode, etape) values (now(), 'complete', 0)
$$, 'le pro crée sa progression (identifiant pris dans la session)');
select is((select user_id from decouverte), pg_temp.id('pro'), 'rattachée à son compte');

select lives_ok($$
  insert into decouverte (user_id, mode, etape, astuces_vues) values (pg_temp.id('pro'), 'complete', 3, array['agenda-telephone'])
  on conflict (user_id) do update set etape = excluded.etape, astuces_vues = excluded.astuces_vues
$$, 'enregistrement par upsert, comme l''application');
select is((select etape from decouverte), 3, 'étape enregistrée');
select is((select astuces_vues from decouverte), array['agenda-telephone'], 'astuces lues enregistrées');

select tests.admin();
update decouverte set maj_at = now() - interval '1 day' where user_id = pg_temp.id('pro');
select tests.connecter(pg_temp.id('pro'));
update decouverte set mode = null, terminee_at = now();
select ok((select maj_at > now() - interval '1 minute' from decouverte), 'date de mise à jour tenue par la base');

-- ------------------------------------------------------------------
-- Valeurs refusées
-- ------------------------------------------------------------------
select throws_ok($$ update decouverte set mode = 'turbo' $$, '23514', null, 'mode inconnu');
select throws_ok($$ update decouverte set etape = 500 $$, '23514', null, 'étape hors limites');

-- ------------------------------------------------------------------
-- Cloisonnement
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('autre'));
select is((select count(*)::int from decouverte), 0, 'un autre compte ne voit pas cette progression');
update decouverte set etape = 9;
select throws_ok($$ insert into decouverte (user_id, etape) values (pg_temp.id('pro'), 9) $$, '42501', null, 'ni ne l''écrit à sa place');
select tests.admin();
select is((select etape from decouverte where user_id = pg_temp.id('pro')), 3, 'la progression du pro est intacte');

select tests.anonyme();
select throws_ok($$ select count(*) from decouverte $$, '42501', null, 'un visiteur n''y a pas accès');

-- Supprimer le compte supprime sa progression.
select tests.admin();
select is(
  (select confdeltype::text from pg_constraint where conrelid = 'public.decouverte'::regclass and contype = 'f'),
  'c', 'progression supprimée avec le compte (on delete cascade)'
);

select * from finish();
rollback;
