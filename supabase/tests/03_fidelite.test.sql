-- Fidélité : crédit des rendez-vous, cartes, récompenses, bons et règles d'accès.
begin;
\ir outils/initialiser.psql
select no_plan();

create temp table t (cle text primary key, id uuid) on commit drop;
grant all on t to public;
create or replace function pg_temp.id(p_cle text) returns uuid language sql as $$ select id from t where cle = p_cle $$;

insert into t values
  ('pro_user', tests.creer_compte('cyp@atelier.test', 'pro', 'Cyp Durand')),
  ('autre_pro_user', tests.creer_compte('zoe@studio.test', 'pro', 'Zoé Studio')),
  ('lea', tests.creer_compte('lea@exemple.test', 'client', 'Léa Martin')),
  ('ines', tests.creer_compte('ines@exemple.test', 'client', 'Inès Petit'));
insert into t select 'pro', tests.creer_pro(pg_temp.id('pro_user'), 'atelier-cyp', 'Atelier Cyp');
insert into t select 'autre_pro', tests.creer_pro(pg_temp.id('autre_pro_user'), 'studio-zoe', 'Studio Zoé');
insert into t select 'pose', tests.creer_prestation(pg_temp.id('pro'), 'Pose complète gel', 5500, 90);
insert into t select 'remp', tests.creer_prestation(pg_temp.id('pro'), 'Remplissage gel', 4200, 75);
-- L'adresse est écrite autrement que celle du compte : la correspondance ignore la casse et les espaces.
insert into t select 'fiche_lea', tests.creer_fiche_client(pg_temp.id('pro'), 'Léa', 'Martin', ' Lea@Exemple.test ');

-- ------------------------------------------------------------------
-- Programme : 1 point par euro, 5 points par visite, 20 points de bienvenue
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('pro_user'));
insert into fidelite_programmes (pro_id, actif, mode, points_par_euro, points_par_visite, bonus_bienvenue, date_depart)
values (pg_temp.id('pro'), true, 'points', 1, 5, 20, current_date - 60);
insert into fidelite_recompenses (pro_id, type, seuil, valeur) values (pg_temp.id('pro'), 'remise_euros', 100, 500);
insert into fidelite_recompenses (pro_id, type, seuil, prestation_id) values (pg_temp.id('pro'), 'prestation_offerte', 300, pg_temp.id('pose'));

select tests.admin();
insert into t select 'r100', id from fidelite_recompenses where seuil = 100;
insert into t select 'r300', id from fidelite_recompenses where seuil = 300;

select tests.connecter(pg_temp.id('autre_pro_user'));
select throws_ok(
  $$ insert into fidelite_recompenses (pro_id, type, seuil, valeur) values (pg_temp.id('pro'), 'remise_euros', 1, 9900) $$,
  '42501', null, 'un pro ne crée pas de récompense chez un autre'
);
select is_empty($$ select * from fidelite_programmes where pro_id = pg_temp.id('pro') $$, 'ni ne lit son programme');

-- Contrôles du programme.
select tests.admin();
select throws_ok($$ update fidelite_programmes set tampons_carte = 20 $$, '23514', null, 'carte de 4 à 16 cases');
select throws_ok($$ update fidelite_programmes set couleur = 'rouge' $$, '23514', null, 'couleur hexadécimale obligatoire');
select throws_ok(
  $$ insert into fidelite_recompenses (pro_id, type, seuil, valeur) values (pg_temp.id('pro'), 'remise_pourcent', 10, 150) $$,
  '23514', null, 'remise de plus de 100 % refusée'
);

-- ------------------------------------------------------------------
-- Intitulés : mêmes textes que titreRecompense côté application
-- ------------------------------------------------------------------

select results_eq(
  $$ select fidelite_titre(r) from (values
       (row(null, null, 'remise_euros', 1, 500, null, '', true, 0, null)::fidelite_recompenses),
       (row(null, null, 'remise_euros', 1, 750, null, '', true, 0, null)::fidelite_recompenses),
       (row(null, null, 'remise_pourcent', 1, 15, null, '', true, 0, null)::fidelite_recompenses),
       (row(null, null, 'option_offerte', 1, 0, null, 'Nail art', true, 0, null)::fidelite_recompenses),
       (row(null, null, 'cadeau', 1, 0, null, '', true, 0, null)::fidelite_recompenses)
     ) as v(r) $$,
  $$ values ('5 € de réduction'), ('7,50 € de réduction'), ('15 % de réduction'), ('Option offerte : Nail art'), ('Cadeau') $$,
  'intitulés des récompenses'
);
select is(
  (select fidelite_titre(r) from fidelite_recompenses r where id = pg_temp.id('r300')),
  'Prestation offerte : Pose complète gel',
  'intitulé d''une prestation offerte'
);

-- ------------------------------------------------------------------
-- Crédit des rendez-vous terminés
-- ------------------------------------------------------------------

select tests.admin();
insert into t select 'rdv1', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() - interval '10 days', pg_temp.id('pose'), false);
insert into t select 'rdv_futur', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() + interval '3 days', pg_temp.id('pose'), false);
insert into t select 'rdv_ancien', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() - interval '90 days', pg_temp.id('pose'), false);
insert into t select 'rdv_anonyme', tests.creer_rdv(pg_temp.id('pro'), '', 'Sans contact', now() - interval '5 days', pg_temp.id('remp'), false);

select tests.connecter(pg_temp.id('pro_user'));
select is(fidelite_synchroniser(), 1, 'un seul rendez-vous à créditer : terminé, après la date de départ, client identifiable');

select tests.admin();
insert into t select 'carte_lea', id from fidelite_cartes where cliente_id = pg_temp.id('fiche_lea');
select isnt(pg_temp.id('carte_lea'), null, 'la carte est ouverte sur la fiche existante (même e-mail)');
select results_eq(
  $$ select solde, total_cumule from fidelite_cartes where id = pg_temp.id('carte_lea') $$,
  $$ values (80, 80) $$,
  '20 de bienvenue + 55 € × 1 + 5 par visite'
);
select results_eq(
  $$ select type, points, libelle from fidelite_mouvements where carte_id = pg_temp.id('carte_lea') order by points $$,
  $$ values ('bienvenue'::text, 20, 'Bonus de bienvenue'::text), ('visite', 60, 'Pose complète gel') $$,
  'historique de la carte'
);
select ok((select numero ~ '^[A-Z2-9]{4} [A-Z2-9]{4}$' from fidelite_cartes where id = pg_temp.id('carte_lea')), 'numéro de carte lisible');

select tests.connecter(pg_temp.id('pro_user'));
select is(fidelite_synchroniser(), 0, 'un rendez-vous n''est jamais crédité deux fois');

-- Points propres à une prestation : ils remplacent la règle générale.
select tests.admin();
update prestations set points_fidelite = 100 where id = pg_temp.id('remp');
insert into t select 'rdv2', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() - interval '2 days', pg_temp.id('remp'), false);
select tests.connecter(pg_temp.id('pro_user'));
select is(fidelite_synchroniser(), 1, 'le remplissage est crédité');
select is((select solde from fidelite_cartes where id = pg_temp.id('carte_lea')), 180, 'la prestation rapporte ses 100 points');

-- Un client inconnu du carnet : sa fiche est créée.
select tests.admin();
insert into t select 'rdv_ines', tests.creer_rdv(pg_temp.id('pro'), 'ines@exemple.test', 'Inès Petit', now() - interval '1 day', pg_temp.id('pose'), false);
select tests.connecter(pg_temp.id('pro_user'));
select is(fidelite_synchroniser(), 1, 'le rendez-vous d''un client inconnu est crédité');
select tests.admin();
select results_eq(
  $$ select prenom, nom from clientes where lower(email) = 'ines@exemple.test' $$,
  $$ values ('Inès'::text, 'Petit'::text) $$,
  'fiche client créée depuis le rendez-vous'
);

-- ------------------------------------------------------------------
-- Côté client
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('lea'));
select is_empty($$ select * from fidelite_cartes $$, 'un client ne lit pas les tables de la fidélité directement');
select results_eq(
  $$ select (c ->> 'solde')::int, c -> 'pro' ->> 'nom', jsonb_array_length(c -> 'recompenses'), c ->> 'titulaire'
     from jsonb_array_elements(mes_cartes_fidelite()) c $$,
  $$ values (180, 'Atelier Cyp'::text, 2, 'Léa Martin'::text) $$,
  'le client retrouve sa carte grâce à son e-mail'
);

select throws_ok(
  $$ select fidelite_activer_recompense(pg_temp.id('carte_lea'), pg_temp.id('r300')) $$,
  'P0001', 'points_insuffisants', 'pas assez de points pour la prestation offerte'
);
insert into t select 'bon', fidelite_activer_recompense(pg_temp.id('carte_lea'), pg_temp.id('r100'));
select tests.admin();
select results_eq(
  $$ select statut, titre, points, code ~ '^[A-Z2-9]{6}$' from fidelite_bons where id = pg_temp.id('bon') $$,
  $$ values ('actif'::text, '5 € de réduction'::text, 100, true) $$,
  'le bon est créé avec un code'
);
select is((select solde from fidelite_cartes where id = pg_temp.id('carte_lea')), 80, 'les points sont déduits');
select is((select total_cumule from fidelite_cartes where id = pg_temp.id('carte_lea')), 180, 'le cumul ne baisse pas (statuts)');

select tests.connecter(pg_temp.id('ines'));
select throws_ok(
  $$ select fidelite_activer_recompense(pg_temp.id('carte_lea'), pg_temp.id('r100')) $$,
  'P0001', 'carte_introuvable', 'personne d''autre ne peut utiliser la carte'
);

-- ------------------------------------------------------------------
-- Côté pro : bons et ajustements
-- ------------------------------------------------------------------

select tests.connecter(pg_temp.id('pro_user'));
select lives_ok($$ select fidelite_traiter_bon(pg_temp.id('bon'), 'annuler') $$, 'le pro annule le bon');
select is((select solde from fidelite_cartes where id = pg_temp.id('carte_lea')), 180, 'les points sont rendus');
select throws_ok($$ select fidelite_traiter_bon(pg_temp.id('bon'), 'utiliser') $$, 'P0001', 'bon_deja_traite', 'un bon ne se traite qu''une fois');

select lives_ok($$ select fidelite_offrir_recompense(pg_temp.id('carte_lea'), pg_temp.id('r100')) $$, 'le pro offre une récompense en caisse');
select tests.admin();
select is(
  (select statut from fidelite_bons where carte_id = pg_temp.id('carte_lea') and statut <> 'annule'),
  'utilise',
  'offerte en caisse : utilisée tout de suite'
);

select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select fidelite_ajuster(pg_temp.id('carte_lea'), 0, '') $$, 'P0001', 'ajustement_invalide', 'ajustement nul refusé');
select fidelite_ajuster(pg_temp.id('carte_lea'), -5000, '');
select is((select solde from fidelite_cartes where id = pg_temp.id('carte_lea')), 0, 'un retrait ne fait jamais passer le solde sous zéro');
select is(
  (select libelle from fidelite_mouvements where carte_id = pg_temp.id('carte_lea') and type = 'ajustement'),
  'Points retirés',
  'motif par défaut'
);

select tests.connecter(pg_temp.id('autre_pro_user'));
select throws_ok($$ select fidelite_ajuster(pg_temp.id('carte_lea'), 50, 'Cadeau') $$, 'P0001', 'carte_introuvable', 'un autre pro ne touche pas aux cartes');
select is_empty($$ select * from fidelite_cartes $$, 'ni ne les voit');
select throws_like($$ select fidelite_ouvrir_carte(pg_temp.id('fiche_lea')) $$, '%introuvable%', 'ni n''ouvre de carte sur la fiche d''un autre');

-- Les fonctions internes ne sont pas appelables depuis l'application.
select tests.connecter(pg_temp.id('pro_user'));
select throws_ok($$ select fidelite_crediter(pg_temp.id('pro')) $$, '42501', null, 'fidelite_crediter est interne');
select throws_ok($$ select fidelite_creer_bon(pg_temp.id('carte_lea'), pg_temp.id('r100'), true) $$, '42501', null, 'fidelite_creer_bon est interne');
select throws_ok($$ insert into fidelite_mouvements (carte_id, type, points) values (pg_temp.id('carte_lea'), 'ajustement', 1000) $$, '42501', null, 'aucun mouvement écrit directement');

-- ------------------------------------------------------------------
-- Mode tampons : un tampon par rendez-vous à partir d'un montant
-- ------------------------------------------------------------------

select tests.admin();
update prestations set points_fidelite = null where id = pg_temp.id('remp');
update fidelite_programmes set mode = 'tampons', montant_min_centimes = 5000, tampons_carte = 8 where pro_id = pg_temp.id('pro');
insert into t select 'rdv_t1', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() - interval '3 hours', pg_temp.id('remp'), false);
insert into t select 'rdv_t2', tests.creer_rdv(pg_temp.id('pro'), 'lea@exemple.test', 'Léa Martin', now() - interval '4 hours', pg_temp.id('pose'), false);
select tests.connecter(pg_temp.id('pro_user'));
select is(fidelite_synchroniser(), 2, 'deux rendez-vous traités');
select tests.admin();
select results_eq(
  $$ select points from fidelite_mouvements where rendez_vous_id in (pg_temp.id('rdv_t1'), pg_temp.id('rdv_t2')) order by points $$,
  $$ values (0), (1) $$,
  '42 € : sous le minimum, aucun tampon ; 55 € : un tampon'
);

-- ------------------------------------------------------------------
-- Page publique et programme en pause
-- ------------------------------------------------------------------

select tests.anonyme();
select results_eq(
  $$ select fidelite_publique(pg_temp.id('pro')) ->> 'mode', jsonb_array_length(fidelite_publique(pg_temp.id('pro')) -> 'recompenses') $$,
  $$ values ('tampons'::text, 2) $$,
  'un visiteur voit le programme et ses récompenses'
);
select tests.admin();
update fidelite_programmes set actif = false where pro_id = pg_temp.id('pro');
select tests.anonyme();
select is(fidelite_publique(pg_temp.id('pro')), null, 'programme en pause : rien n''est affiché');
select tests.connecter(pg_temp.id('pro_user'));
select is(fidelite_synchroniser(), 0, 'programme en pause : rien n''est crédité');
select tests.connecter(pg_temp.id('lea'));
select is(jsonb_array_length(mes_cartes_fidelite()), 0, 'ni proposé au client');

select * from finish();
rollback;
