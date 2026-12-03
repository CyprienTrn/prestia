# Équipe : collaborateurs, horaires et accès

## Ce que fait le lot

- **Espace pro, « Équipe »** (`/espace/equipe`, menu « Au quotidien ») :
  - ajouter un collaborateur ;
  - choisir sa couleur, ses horaires (« Comme le salon » ou les siens), ses prestations, ses congés et absences ;
  - l'activer ou le désactiver, l'inviter, le retirer ;
  - « Planning de l'équipe » : les rendez-vous de la semaine, chacun confiable à une autre personne.
- **Réservation en ligne** (page publique, page de réservation, widget) : étape « Avec qui ? ».
  - « Peu importe » montre les créneaux de toute l'équipe ; la base confie le rendez-vous à la première personne libre, dans l'ordre de l'équipe.
- **Espace collaborateur** (`/collaborateur`), avec son propre compte :
  - son agenda de la semaine ;
  - ses clients et leur fiche technique (sans les notes privées du salon).
- **Invitation** : un lien `/rejoindre/:cle`, valable 14 jours, envoyé par e-mail ou copié.
  - Il ne fonctionne qu'avec l'adresse e-mail invitée.

## Règles

| Sujet | Règle |
| --- | --- |
| Titulaire | C'est une ligne de l'équipe (`titulaire = true`), créée pour chaque pro existant et à chaque inscription. Les rendez-vous saisis sans personne lui reviennent. |
| Limite | Essentiel : 3 personnes actives, titulaire compris. Signature : sans limite. |
| Retour en Essentiel | Les personnes en trop (dans l'ordre de l'équipe) sont suspendues : ni réservables, ni accès. Rien n'est supprimé. |
| Horaires propres | Ne suivent pas les ouvertures exceptionnelles du salon. Les fermetures et congés du salon valent pour tout le monde. |
| Absences personnelles | `exceptions_planning.collaborateur_id` renseigné. La page Horaires du salon ne les montre pas. |
| Retrait | Les rendez-vous à venir reviennent au titulaire ; l'historique passe au titulaire. |

## Installation

1. Exécuter `supabase/migrations/20261214090000_collaborateurs.sql` (après les lots réservation, widget, e-mails, support et page Signature).
2. Redéployer la fonction d'envoi des e-mails (`supabase/functions/_shared/emails.ts` : nouveau type `equipe_invitation`).
3. Tests : `pg_prove … 25_equipe.test.sql`, `npx vitest run`, `npx playwright test e2e/equipe.spec.ts`.

## Base

- Tables :
  - `collaborateurs` : droits RLS du titulaire, colonnes modifiables limitées ;
  - `collaborateur_prestations`.
- Colonnes ajoutées : `rendez_vous.collaborateur_id`, `exceptions_planning.collaborateur_id`.
- Fonctions :
  - `plages_collaborateur(collab, jour)` ;
  - `equipe_en_service(pro)` ;
  - `reserver_en_ligne(…, p_collaborateur_id)` et `widget_reserver(…, p_collaborateur_id)` ;
  - `inviter_collaborateur`, `retirer_collaborateur`, `rdv_attribuer` ;
  - `invitation_equipe`, `rejoindre_equipe`, `mon_equipe` ;
  - `mon_agenda_equipe`, `mes_clients_equipe`, `fiche_client_equipe`.
- `page_publique` ajoute `equipe`, ainsi que `collaborateur_id` sur `exceptions` et `occupes`.
  - L'ancienne fonction devient `page_publique_salon`, interne.

## Écrans du projet à adapter (non fournis)

- **AgendaPage et ClientesPage** fonctionnent sans changement : tous les rendez-vous du salon restent visibles, et un rendez-vous créé sans personne revient au titulaire.
  - Si l'agenda lit `exceptions_planning` directement, filtrer `collaborateur_id is null` pour ne pas afficher les congés d'un collaborateur comme une fermeture du salon.
- **Après connexion**, un collaborateur arrive sur l'accueil ; « Mon espace équipe » est dans le menu du compte.
  - Le lien d'invitation le ramène directement grâce à `?suite=`.
