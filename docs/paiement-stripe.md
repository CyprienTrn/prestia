# Paiement des abonnements avec Stripe

Ce guide part de zéro : ce qu'est Stripe, comment Prestia s'en sert, comment le mettre en place sur votre projet Supabase hébergé, comment simuler des paiements sans dépenser un centime, puis comment passer en réel.

Comptez environ une heure pour la mise en place en mode test.

---

## 1. Stripe en cinq notions

- **Le compte Stripe.** Il encaisse les paiements par carte pour vous, puis vous les reverse sur votre compte bancaire. Prestia ne voit jamais un numéro de carte.
- **Le mode test.** C'est un double complet de votre compte, avec des cartes fictives. Tout y est gratuit et sans conséquence. On y reste tant que tout n'est pas vérifié. Les clés de test commencent par `sk_test_`.
- **La page de paiement (Checkout).** C'est une page hébergée par Stripe, à vos couleurs. Le pro y saisit sa carte, puis Stripe le renvoie sur Prestia.
- **Le webhook.** C'est un message que Stripe envoie à Prestia à chaque événement : paiement réussi, renouvellement, échec, arrêt. C'est lui qui active la formule. Le navigateur, lui, n'a jamais le dernier mot.
- **L'espace client (portail).** C'est une page Stripe où le pro change sa carte, télécharge ses factures et arrête son abonnement. Le bouton « Gérer mon abonnement » y mène.

## 2. Ce qui se passe quand un pro paie

1. Sur `/espace/abonnement/paiement`, le pro choisit sa formule, ajoute un code promo s'il en a un, puis clique sur « Payer 19 € ».
2. La base enregistre la commande au prix qu'elle calcule elle-même (offre du moment, code promo).
3. La fonction `paiement-stripe` crée la page de paiement Stripe et y envoie le pro.
4. Le pro paie. Stripe le renvoie sur `/espace/abonnement/paiement/retour`, qui affiche « Confirmation du paiement… ».
5. En quelques secondes, Stripe prévient la fonction `stripe-webhook`. Celle-ci marque la commande payée et active la formule jusqu'à la fin de la période payée. La page de retour affiche alors « Votre formule Signature est active ».
6. Chaque mois (ou chaque année), Stripe renouvelle et prélève tout seul. Le webhook prolonge la formule à chaque paiement.

### Les prix

Stripe facture toujours le **prix habituel** de la formule. Prestia retire lui-même les remises prévues :

- **au premier paiement**, par un bon de réduction à usage unique posé sur la page Stripe ;
- **aux renouvellements**, par une ligne « Offre de lancement » (ou « Code XXX ») en négatif sur la facture.

Stripe laisse chaque facture de renouvellement en brouillon environ une heure : c'est pendant ce délai que le webhook ajoute la ligne.

Exemple : Signature à 29 €, offre de lancement à 19 € pendant 3 mois, et code −50 % pendant 3 mois. Les prélèvements sont 9,50 €, 9,50 €, 9,50 €, puis 29 €. C'est exactement l'échéancier affiché sur la page de paiement : la base (`stripe_montant_cycle`) et l'écran appliquent la même règle.

### Les cas particuliers

| Situation | Ce qui se passe |
|---|---|
| Code à 100 % | Rien à payer aujourd'hui. Stripe enregistre quand même la carte pour les mois suivants. |
| Formule déjà payée jusqu'à une date (plus de 2 jours) | Rien aujourd'hui. Le premier prélèvement a lieu à cette date. |
| Passage d'Essentiel à Signature | L'ancien abonnement s'arrête au paiement. Le temps non utilisé est déduit des prochains prélèvements. |
| Passage du mois à l'année, même formule | L'abonnement à l'année démarre à la fin du mois déjà payé. L'abonnement au mois s'arrête à cette date. |
| Même formule, même facturation, déjà en cours | Rien à payer : la page le dit et propose « Gérer mon abonnement ». |
| Le pro abandonne sur la page Stripe | Retour sur Prestia avec « Paiement interrompu. Rien n'a été prélevé. » La commande est gardée. |
| Stripe pas encore configuré | La commande est enregistrée comme avant (« Commande enregistrée »). Vous pouvez l'activer à la main (section 8). |

### Les fichiers

| Fichier | Rôle |
|---|---|
| `supabase/migrations/20261206090000_stripe.sql` | Colonnes Stripe des commandes, factures, échéancier, fonctions du webhook, `mon_abonnement_stripe`. |
| `supabase/functions/_shared/stripe.ts` | Toute la logique : appels à Stripe, signature, traitement des événements. |
| `supabase/functions/paiement-stripe/index.ts` | Ouvre la page de paiement ou l'espace client. Réservée aux pros connectés. |
| `supabase/functions/stripe-webhook/index.ts` | Reçoit les événements de Stripe. |
| `src/pages/espace/PaiementPage.tsx` | Page de paiement. |
| `src/pages/espace/PaiementRetourPage.tsx` | Page de retour après Stripe. |
| `src/components/abonnement/BoutonGestion.tsx` | « Gérer mon abonnement ». |

---

## 3. Mise en place (mode test)

### 3.1 Créer le compte Stripe

1. Créez un compte sur [stripe.com](https://dashboard.stripe.com/register). Inutile de renseigner votre activité tout de suite : le mode test fonctionne sans.
2. Vérifiez en haut du tableau de bord que vous êtes en **mode test** (ou dans un « sandbox », l'environnement de test de Stripe).
3. **Développeurs → Clés API** : copiez la **clé secrète**, `sk_test_…`. Elle ne doit jamais aller dans le code de l'application ni dans un fichier `.env` en `VITE_`.

### 3.2 Régler Stripe

Ces réglages se trouvent dans **Paramètres** (la roue dentée). Faites-les en mode test, puis vérifiez-les aussi en mode réel.

1. **Image de marque** : nom « Prestia », icône, couleur principale `#7A2E4D`. Ils s'appliquent à la page de paiement, aux reçus et à l'espace client.
2. **Billing → Portail client** : activez le portail, puis autorisez :
   - la mise à jour des moyens de paiement ;
   - l'historique des factures ;
   - l'annulation des abonnements, **à la fin de la période de facturation** ;
   - laissez **désactivé** le changement d'offre : les changements de formule passent par Prestia, qui applique ses propres prix.

   **Enregistrez.** Sans cet enregistrement, « Gérer mon abonnement » affiche une erreur.
3. **Billing → Abonnements et e-mails** :
   - activez les nouvelles tentatives automatiques en cas d'échec (« Smart Retries ») ;
   - choisissez ce qui arrive à l'abonnement quand toutes les tentatives ont échoué : « annuler l'abonnement » est le plus simple ;
   - activez l'e-mail au client quand un paiement échoue, avec le lien pour mettre à jour sa carte.
4. **E-mails clients** : activez les reçus des paiements réussis et l'envoi des factures.
5. **Factures** : vos coordonnées. Si votre entreprise n'applique pas la TVA (franchise en base), ajoutez dans le pied de facture la mention prévue par la loi, par exemple « TVA non applicable, art. 293 B du CGI ». Faites valider ce point par votre comptable : ce guide n'est pas un conseil fiscal.

### 3.3 Appliquer la migration

Dans Supabase, ouvrez **SQL Editor** et collez puis exécutez `supabase/migrations/20261206090000_stripe.sql`, comme vos autres migrations. Elle a besoin des migrations du paiement (`20261202…`) et des offres (`20261203…`).

### 3.4 Déployer les deux fonctions

Depuis le dossier du projet (Docker n'est pas nécessaire) :

```bash
npx supabase login
npx supabase link --project-ref <ref-du-projet>

npx supabase functions deploy paiement-stripe --use-api
npx supabase functions deploy stripe-webhook --no-verify-jwt --use-api
```

`--no-verify-jwt` pour le webhook : Stripe n'a pas de compte Prestia, et c'est la signature Stripe que la fonction vérifie. `paiement-stripe` garde la vérification : seul un pro connecté peut l'appeler.

### 3.5 Créer le webhook chez Stripe

1. Dans Stripe, ouvrez **Développeurs → Webhooks** (dans Workbench), puis **Ajouter une destination**.
2. Événements à cocher, et seulement ceux-là :
   - `checkout.session.completed`
   - `invoice.created`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
3. Type de destination : **point de terminaison webhook**. Si Stripe le demande, choisissez le contenu complet (« snapshot »).
4. URL : `https://<ref-du-projet>.supabase.co/functions/v1/stripe-webhook`.
5. Une fois créée, affichez la **clé secrète de signature**, `whsec_…`, et copiez-la.

### 3.6 Donner les clés aux fonctions

Ouvrez **Supabase → Edge Functions → Secrets**, ou passez par la CLI :

```bash
npx supabase secrets set \
  STRIPE_SECRET_KEY="sk_test_…" \
  STRIPE_WEBHOOK_SECRET="whsec_…" \
  SITE_URL="https://votre-domaine.fr" \
  STRIPE_HORLOGES_TEST="1"
```

- `SITE_URL` : l'adresse de Prestia en production. En mode test, `http://localhost:5173` est aussi accepté comme adresse de retour, pour essayer depuis votre machine.
- `STRIPE_HORLOGES_TEST=1` : en test seulement, chaque nouveau client reçoit une « horloge de test » pour simuler les renouvellements (section 4.6). Retirez-la en production. Elle est de toute façon ignorée avec une clé `sk_live_`.

C'est prêt. La page de paiement envoie maintenant vers Stripe.

---

## 4. Simuler des paiements (mode test)

En mode test, aucune vraie carte n'est acceptée. On utilise des cartes de Stripe. Pour toutes : une date d'expiration future (par exemple 12/34), n'importe quel code à 3 chiffres, et n'importe quel nom.

| Carte | Effet |
|---|---|
| `4242 4242 4242 4242` | Carte Visa générique qui fonctionne. |
| `4000 0027 6000 3184` | Demande une authentification (3D Secure) à chaque opération. |
| `4000 0000 0000 0002` | Paiement refusé (« card_declined »). |
| `4000 0000 0000 0341` | Enregistrement de la carte accepté, mais prélèvements refusés : utile pour simuler un renouvellement qui échoue. |

Pour essayer depuis votre machine, lancez l'application (`npm run dev`) et connectez-vous avec un compte pro.

### 4.1 Un paiement qui réussit

1. Ouvrez **Abonnement**, choisissez Signature au mois, cochez la case, puis cliquez sur « Payer 29 € ».
2. Sur la page Stripe, utilisez la carte `4242 4242 4242 4242`.
3. Vous revenez sur Prestia : « Confirmation du paiement… », puis « Votre formule Signature est active ».
4. Ce que vous pouvez vérifier :
   - **Abonnement** affiche « Prochain prélèvement : 29 € le … » ;
   - dans Stripe, **Clients** montre le pro, avec son abonnement et sa facture payée ;
   - dans Supabase (Table Editor), la commande est `payee`, avec `stripe_abonnement` rempli, et `stripe_factures` contient la facture n° 1.

### 4.2 Authentification 3D Secure

Recommencez avec `4000 0027 6000 3184`. Stripe affiche une fenêtre d'authentification de test : cliquez sur « Complete ». Le reste est identique.

### 4.3 Carte refusée, ou paiement abandonné

- Avec `4000 0000 0000 0002`, Stripe affiche le refus sur sa page. Rien ne change dans Prestia.
- Cliquez sur la flèche de retour de la page Stripe : Prestia affiche « Paiement interrompu. Rien n'a été prélevé. »

### 4.4 Codes promo et offres

1. Créez un code dans Supabase, en SQL :

   ```sql
   insert into codes_promo (code, libelle, type, valeur, cycles, fin)
   values ('TEST50', 'Moitié prix', 'pourcentage', 50, 3, now() + interval '30 days');
   ```

2. Payez Signature au mois avec ce code : la page Stripe affiche 29 € et une réduction « Moitié prix ». Vous payez 14,50 €.
3. Les 2 renouvellements suivants seront aussi à 14,50 €, puis à 29 € (à vérifier avec 4.6).

Même principe avec une offre du moment (`offres_abonnement`, voir le guide des offres).

### 4.5 Code à 100 %

Avec un code `pourcentage` à 100 % sur 1 cycle : « Rien à régler aujourd'hui », puis le bouton « Continuer · 0 € aujourd'hui ». Stripe demande la carte sans rien prélever, et la formule est active.

### 4.6 Renouvellements : faire avancer le temps

Pour voir un renouvellement sans attendre un mois, Stripe propose des **horloges de test**. On attache un client à une horloge : tout ce qui le concerne côté abonnements suit cette horloge, qu'on fait avancer pour observer les effets.

1. Vérifiez que `STRIPE_HORLOGES_TEST=1` est bien défini (3.6).
2. Utilisez un pro **qui n'a encore jamais payé**. L'horloge est posée à la création du client Stripe ; pour un pro déjà client, supprimez sa ligne dans `stripe_clients` pour repartir de zéro.
3. Payez Signature au mois avec `TEST50` et la carte `4242…`.
4. Dans Stripe, ouvrez **Clients**, puis le client : une icône d'horloge l'accompagne. Cliquez sur **Avancer le temps** et allez jusqu'au jour du renouvellement, quelques minutes après l'heure du premier paiement.
5. Attendez une minute. Stripe crée la facture de renouvellement, et le webhook y ajoute la ligne « Moitié prix » (−14,50 €).
6. Avancez encore d'un jour : la facture est finalisée et payée. Dans Prestia, **Abonnement** affiche le prélèvement suivant.
7. Continuez mois par mois : au 4e prélèvement, la ligne de remise disparaît et le montant passe à 29 €.

Stripe limite chaque avance de l'horloge : on ne peut avancer que de deux périodes à la fois ; pour un abonnement mensuel, deux mois au plus.

### 4.7 Renouvellement refusé

1. Dans Prestia, cliquez sur « Gérer mon abonnement » et remplacez la carte par `4000 0000 0000 0341`.
2. Avancez l'horloge jusqu'au renouvellement suivant, puis d'un jour.
3. Le prélèvement échoue. **Abonnement** affiche « Le dernier prélèvement n'est pas passé : vérifiez votre carte », avec le bouton « Mettre à jour ma carte ».
4. Remettez la carte `4242…` dans l'espace client. Stripe retente, et l'alerte disparaît une fois le paiement passé.

### 4.8 Arrêter l'abonnement

1. Cliquez sur « Gérer mon abonnement », puis sur **Annuler l'abonnement**.
2. Revenez sur Prestia : **Abonnement** affiche « Fin de l'abonnement : se termine le … », et propose « Reprendre mon abonnement ».
3. La formule reste active jusqu'à cette date, puis Prestia repasse en Essentiel.

### 4.9 Changer de formule

1. Abonné à Essentiel au mois, choisissez Signature et payez.
2. La page de paiement prévient que « Votre abonnement Essentiel au mois s'arrête au paiement ».
3. Dans Stripe, l'ancien abonnement est annulé, et un crédit (temps non utilisé) apparaît sur le client. Il sera déduit des prochains prélèvements.

### 4.10 Vérifier que les messages arrivent

- **Côté Stripe** : **Développeurs → Webhooks → votre destination** liste chaque événement envoyé et la réponse reçue. Elle doit être `200`.
- **Côté Supabase** : **Edge Functions → stripe-webhook → Logs**. Chaque événement y laisse une ligne, par exemple « invoice.created (evt_…) : facture in_… : paiement n° 2, 1450 centimes retirés ».
- **En base** : `select * from stripe_evenements order by recu_le desc limit 20;`

---

## 5. Passer en réel

1. Dans Stripe, quittez le mode test et **activez votre compte** : entreprise, SIRET, représentant, compte bancaire (IBAN) pour les virements.
2. Refaites en mode réel les réglages de la section 3.2 qui ne sont pas partagés, en particulier le **portail client**.
3. Créez un **nouveau webhook en mode réel**, avec la même URL et les mêmes 6 événements. Il a sa propre clé `whsec_…`.
4. Remplacez les secrets :

   ```bash
   npx supabase secrets set STRIPE_SECRET_KEY="sk_live_…" STRIPE_WEBHOOK_SECRET="whsec_…(réel)" SITE_URL="https://votre-domaine.fr"
   npx supabase secrets unset STRIPE_HORLOGES_TEST
   ```

5. Faites un vrai paiement avec votre propre carte, vérifiez qu'il active bien la formule, puis remboursez-le depuis Stripe (**Paiements → le paiement → Rembourser**) et annulez l'abonnement.

Les clients et abonnements de test ne passent pas en réel : chaque mode a les siens. En réel, un pro qui avait un client de test aura un nouveau client Stripe : la colonne `stripe_clients` se met à jour d'elle-même au premier paiement. Si vous passez en réel sur la même base, videz d'abord `stripe_clients`.

## 6. Au quotidien

- **Voir l'argent encaissé** : Stripe, **Paiements** et **Soldes**. Les virements vers votre banque partent automatiquement, selon le calendrier choisi.
- **Voir les abonnements** : Stripe, **Abonnements** ; ou dans Prestia, la table `commandes` (colonnes `stripe_*`).
- **Rembourser** : Stripe, **Paiements → Rembourser**. Un remboursement ne change pas la formule dans Prestia. Pour retirer l'accès tout de suite, annulez aussi l'abonnement dans Stripe, puis :

  ```sql
  update abonnements set jusqua = now() where pro_id = '<id du pro>';
  ```

- **Offrir un mois ou activer à la main** : créez un code à 100 % (section 4.5). Pour une commande enregistrée quand Stripe n'était pas configuré, utilisez `select activer_commande('<id de la commande>');` (SQL Editor).
- **Contestations (litiges)** : Stripe vous prévient par e-mail. Répondez depuis **Paiements → Litiges**.

## 7. Ce que ça coûte

- **Paiement** : en France, Stripe prend 1,5 % + 0,25 € par paiement avec une carte standard de l'Espace économique européen.
- **Abonnements** : la tarification à l'utilisation de Stripe Billing est de 0,7 % du volume traité par Billing.
- **Exemple** : un prélèvement de 29 € coûte environ 0,69 € + 0,20 €, soit à peu près 0,89 €.
- **Mode test** : il est gratuit.

Vérifiez les tarifs à jour sur [stripe.com/fr/pricing](https://stripe.com/fr/pricing).

## 8. En cas de problème

| Ce que vous voyez | Cause probable | Que faire |
|---|---|---|
| « Commande enregistrée… le paiement en ligne n'est pas encore ouvert » | Fonction `paiement-stripe` absente, ou `STRIPE_SECRET_KEY` manquante | 3.4 et 3.6. |
| « Le service de paiement n'a pas répondu » | Clé Stripe invalide (test/réel mélangés), ou Stripe a refusé la demande | Logs de `paiement-stripe` dans Supabase. |
| La page de retour reste sur « Confirmation du paiement… » | Le webhook n'arrive pas | Stripe → Webhooks → votre destination : réponse `401` = fonction déployée sans `--no-verify-jwt` ; `400` = mauvaise clé `whsec_` ; adresse introuvable = URL erronée. |
| « Gérer mon abonnement » affiche une erreur | Portail client pas enregistré dans ce mode | 3.2, point 2. |
| La remise n'apparaît pas sur un renouvellement | `invoice.created` non coché, ou webhook arrivé après la finalisation | Cochez l'événement. Les logs indiquent « paiement n° … ». |
| Retour vers `localhost` refusé en réel | Voulu : en réel, seule `SITE_URL` est acceptée | Testez en mode test, ou depuis le site en ligne. |

## 9. Tests

- **Vitest** : `src/tests/unitaires/stripe.test.ts`, la logique des fonctions avec un faux Stripe ; `src/tests/fonctionnels/paiement*.test.tsx`, les écrans.
- **pgTAP** : `supabase/tests/17_stripe.test.sql`, l'échéancier, les factures et les droits.
- **E2E** : `e2e/stripe.spec.ts`. Stripe y est simulé et le webhook est remplacé par ses fonctions SQL ; ces tests demandent un Supabase local (Docker).
