-- Promotions : calcul de la remise, période, arrêt manuel, droits, prix enregistré sur le rendez-vous.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('autre_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio')),
  ('client_user', tests.creer_compte('lea@client.test', 'client', 'Léa Martin'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'autre', tests.creer_pro(pg_temp.id('autre_user'), 'studio-zoe', 'Studio Zoé');
insert into t select 'pose', tests.creer_prestation(pg_temp.id('pro'), 'Pose complète gel', 5000, 90);
insert into t select 'remplissage', tests.creer_prestation(pg_temp.id('pro'), 'Remplissage', 3500, 60);
insert into t select 'manucure', tests.creer_prestation(pg_temp.id('pro'), 'Manucure', 2000, 30);
insert into t select 'zoe_pose', tests.creer_prestation(pg_temp.id('autre'), 'Pose Zoé', 6000, 90);

-- Réservation en ligne, comme la fonction reserver_creneau du projet (sans prix fourni).
create or replace function pg_temp.reserver(p_prestation uuid, p_prix integer default null) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.rendez_vous (pro_id, prestation_id, prestation_nom, debut, fin, cliente_nom, cliente_email, en_ligne, prix_centimes)
  select p.pro_id, p.id, p.nom, now() + interval '3 days', now() + interval '3 days 1 hour', 'Léa Martin', 'lea@client.test', true, p_prix
  from public.prestations p where p.id = p_prestation
  returning id into v;
  return v;
end;
$$;
create or replace function pg_temp.rdv(p_id uuid) returns jsonb language sql as $$
  select jsonb_build_object('prix', prix_centimes, 'initial', prix_initial_centimes, 'motif', promotion_motif, 'promotion', promotion_id)
  from public.rendez_vous where id = p_id
$$;
grant execute on all functions in schema pg_temp to public;

-- ------------------------------------------------------------------
-- Calcul de la remise
-- ------------------------------------------------------------------
select is(promotion_remise(5000, 'pourcentage', 20), 1000, '20 % de 50 € : 10 €');
select is(promotion_remise(3333, 'pourcentage', 15), 500, 'arrondi au centime le plus proche (499,95 → 500)');
select is(promotion_remise(5000, 'montant', 800), 800, 'montant retiré');
select is(promotion_remise(2000, 'montant', 5000), 2000, 'jamais en dessous de 0 €');
select is(promotion_remise(0, 'pourcentage', 50), 0, 'prestation gratuite : rien à retirer');

-- ------------------------------------------------------------------
-- Droits
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
select lives_ok($$
  insert into promotions (pro_id, motif, type, valeur, debut, fin)
  values (pg_temp.id('pro'), 'Noël', 'pourcentage', 20, now() - interval '1 day', now() + interval '10 days')
$$, 'le pro crée une promotion sur toute sa carte');
insert into t select 'noel', id from promotions where motif = 'Noël';

select throws_ok($$
  insert into promotions (pro_id, motif, type, valeur) values (pg_temp.id('autre'), 'Pirate', 'pourcentage', 90)
$$, '42501', null, 'pas de promotion sur la carte d''un autre');
select throws_ok($$ insert into promotions (pro_id, motif, type, valeur) values (pg_temp.id('pro'), 'Trop', 'pourcentage', 95) $$,
  '23514', null, 'pas plus de 90 %');
select throws_ok($$ insert into promotions (pro_id, motif, type, valeur) values (pg_temp.id('pro'), '  ', 'montant', 500) $$,
  '23514', null, 'un motif est obligatoire');
select throws_ok($$ insert into promotions (pro_id, motif, type, valeur, debut, fin) values (pg_temp.id('pro'), 'Envers', 'montant', 500, now(), now() - interval '1 day') $$,
  '23514', null, 'la fin vient après le début');
select throws_ok($$ insert into promotions (pro_id, motif, type, valeur, toutes_prestations) values (pg_temp.id('pro'), 'Vide', 'montant', 500, false) $$,
  '23514', null, 'une sélection vide est refusée');

select tests.connecter(pg_temp.id('autre_user'));
select is((select count(*)::int from promotions), 0, 'un autre pro ne voit pas mes promotions');
update promotions set valeur = 90;
select tests.admin();
select is((select valeur from promotions where id = pg_temp.id('noel')), 20, 'ni ne les modifie');

select tests.anonyme();
select throws_ok($$ select count(*) from promotions $$, '42501', null, 'un visiteur ne lit pas la table');
select throws_ok($$ select * from promotion_en_cours(pg_temp.id('pose')) $$, '42501', null, 'le calcul interne n''est pas exposé');

-- ------------------------------------------------------------------
-- Prix publics
-- ------------------------------------------------------------------
select is(jsonb_array_length(promotions_publiques(array[pg_temp.id('pro')])), 3, 'les trois prestations sont en promotion');
select is(
  (select e from jsonb_array_elements(promotions_publiques(array[pg_temp.id('pro')])) e where e ->> 'prestation_id' = pg_temp.id('pose')::text)
    - 'fin' - 'pro_id' - 'prestation_id',
  '{"prix_initial": 5000, "prix": 4000, "motif": "Noël", "type": "pourcentage", "valeur": 20}'::jsonb,
  'prix habituel, prix réduit, motif et remise'
);
select is(jsonb_array_length(promotions_publiques(array[pg_temp.id('autre')])), 0, 'rien chez un pro sans promotion');
select is(jsonb_array_length(promotions_publiques(array[pg_temp.id('pro'), pg_temp.id('autre')])), 3, 'plusieurs pros en un appel (marketplace)');

-- Une prestation masquée ou archivée n'apparaît pas.
select tests.admin();
update prestations set visible = false where id = pg_temp.id('manucure');
select tests.anonyme();
select is(jsonb_array_length(promotions_publiques(array[pg_temp.id('pro')])), 2, 'prestation masquée : absente');
select tests.admin();
update prestations set visible = true where id = pg_temp.id('manucure');

-- ------------------------------------------------------------------
-- La plus avantageuse s'applique, sans cumul
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
insert into promotions (pro_id, motif, type, valeur, toutes_prestations, prestations, debut, fin)
values (pg_temp.id('pro'), 'Spécial pose', 'montant', 1500, false, array[pg_temp.id('pose')], now() - interval '1 hour', now() + interval '2 days');
select tests.anonyme();
select is(
  (select e ->> 'motif' from jsonb_array_elements(promotions_publiques(array[pg_temp.id('pro')])) e where e ->> 'prestation_id' = pg_temp.id('pose')::text),
  'Spécial pose', 'la pose prend la remise de 15 € (plus forte que 20 %)'
);
select is(
  (select (e ->> 'prix')::int from jsonb_array_elements(promotions_publiques(array[pg_temp.id('pro')])) e where e ->> 'prestation_id' = pg_temp.id('pose')::text),
  3500, 'sans cumul : 50 € − 15 €'
);
select is(
  (select e ->> 'motif' from jsonb_array_elements(promotions_publiques(array[pg_temp.id('pro')])) e where e ->> 'prestation_id' = pg_temp.id('remplissage')::text),
  'Noël', 'le remplissage, hors sélection, garde Noël'
);

-- ------------------------------------------------------------------
-- Période : programmée, terminée, arrêtée
-- ------------------------------------------------------------------
select tests.admin();
insert into promotions (pro_id, motif, type, valeur, debut, fin) values
  (pg_temp.id('autre'), 'Soldes d''hiver', 'pourcentage', 50, now() + interval '5 days', now() + interval '20 days'),
  (pg_temp.id('autre'), 'Rentrée', 'pourcentage', 50, now() - interval '30 days', now() - interval '1 day'),
  (pg_temp.id('autre'), 'Lancement', 'pourcentage', 30, now() - interval '3 days', null);
select tests.anonyme();
select is(
  (select e ->> 'motif' from jsonb_array_elements(promotions_publiques(array[pg_temp.id('autre')])) e),
  'Lancement', 'ni la promotion programmée ni la terminée : seulement celle sans date de fin'
);

select tests.admin();
update promotions set arretee_at = now() where motif = 'Lancement';
select tests.anonyme();
select is(jsonb_array_length(promotions_publiques(array[pg_temp.id('autre')])), 0, 'arrêtée à la main : plus de prix réduit');

-- ------------------------------------------------------------------
-- Rendez-vous réservé en ligne
-- ------------------------------------------------------------------
select tests.admin();
insert into t select 'rdv_pose', pg_temp.reserver(pg_temp.id('pose'));
select is(pg_temp.rdv(pg_temp.id('rdv_pose')) - 'promotion', '{"prix": 3500, "initial": 5000, "motif": "Spécial pose"}'::jsonb,
  'le rendez-vous garde le prix payé, le prix habituel et le motif');
select is(pg_temp.rdv(pg_temp.id('rdv_pose')) ->> 'promotion', (select id::text from promotions where motif = 'Spécial pose'), 'et la promotion appliquée');

-- Un prix fourni par le navigateur est ignoré : le calcul part du prix de la prestation.
insert into t select 'rdv_force', pg_temp.reserver(pg_temp.id('remplissage'), 100);
select is((pg_temp.rdv(pg_temp.id('rdv_force')) ->> 'prix')::int, 2800, 'prix forcé à 1 € ignoré : 35 € − 20 % = 28 €');
select is((pg_temp.rdv(pg_temp.id('rdv_force')) ->> 'initial')::int, 3500, 'le prix habituel vient de la prestation');

-- Hors promotion : prix habituel, sans motif (même si un autre prix est envoyé).
insert into t select 'rdv_zoe', pg_temp.reserver(pg_temp.id('zoe_pose'), 1);
select is(pg_temp.rdv(pg_temp.id('rdv_zoe')), '{"prix": 6000, "initial": null, "motif": null, "promotion": null}'::jsonb, 'sans promotion : prix habituel');

-- Un rendez-vous ajouté par le pro (pas en ligne) garde le prix qu'il a fixé.
insert into t select 'rdv_pro', tests.creer_rdv(pg_temp.id('pro'), 'ines@client.test', 'Inès', now() + interval '4 days', pg_temp.id('pose'), false, 4800);
select is(pg_temp.rdv(pg_temp.id('rdv_pro')), '{"prix": 4800, "initial": null, "motif": null, "promotion": null}'::jsonb, 'rendez-vous du pro : son prix, sans promotion');

-- Supprimer la promotion ne change pas les rendez-vous déjà pris.
delete from promotions where motif = 'Spécial pose';
select is(pg_temp.rdv(pg_temp.id('rdv_pose')) - 'promotion', '{"prix": 3500, "initial": 5000, "motif": "Spécial pose"}'::jsonb, 'le rendez-vous garde son prix et son motif');
select is(pg_temp.rdv(pg_temp.id('rdv_pose')) ->> 'promotion', null, 'seul le lien vers la promotion disparaît');

-- Modifier un rendez-vous ne recalcule rien.
update rendez_vous set note = 'Forme amande' where id = pg_temp.id('rdv_force');
select is((pg_temp.rdv(pg_temp.id('rdv_force')) ->> 'prix')::int, 2800, 'le prix reste celui de la réservation');

-- ------------------------------------------------------------------
-- Arrêt manuel par le pro
-- ------------------------------------------------------------------
select tests.connecter(pg_temp.id('pro_user'));
select lives_ok($$ update promotions set arretee_at = now() where id = pg_temp.id('noel') $$, 'le pro arrête sa promotion');
select tests.anonyme();
select is(jsonb_array_length(promotions_publiques(array[pg_temp.id('pro')])), 0, 'plus aucun prix réduit chez lui');
select tests.admin();
insert into t select 'rdv_apres', pg_temp.reserver(pg_temp.id('manucure'));
select is((pg_temp.rdv(pg_temp.id('rdv_apres')) ->> 'prix')::int, 2000, 'une réservation après l''arrêt paie le prix habituel');

select * from finish();
rollback;
