# Module de réservation

Le parcours de réservation client : choix de la prestation et des options, date et heure, coordonnées, confirmation.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `src/components/reservation/ModuleReservation.tsx` | Le parcours complet, en un composant. |
| `src/components/reservation/GrilleCreneaux.tsx` | La grille de créneaux de la page publique (panneau et section Disponibilités), avec son cadre `CadreGrille`. |
| `src/components/reservation/contexteGrille.ts` | Apparence de cette grille ; sans fournisseur, l'apparence d'origine. |
| `src/lib/grilleReservation.ts` | Réglages de la grille en formule Signature : modèles, lecture sûre, regroupements, créneau le plus proche. |
| `src/lib/reservation.ts` | Durée et prix avec options, règles des créneaux, créneau lu dans l'adresse, fichier d'agenda (.ics). Aucune dépendance à l'interface. |
| `src/lib/reservationService.ts` | Lecture des données (page publique + promotions) et réservation (`reserver_en_ligne`). |
| `src/pages/ReserverPage.tsx` | La page `/pros/:slug/reserver` : lit et tient à jour l'adresse (`?prestation=…&creneau=…&options=…`), préremplit les coordonnées d'un client connecté. |

## Règles

- Les créneaux sont calculés par `src/lib/disponibilites.ts`, **le même moteur que la page publique** : un créneau proposé sur la page publique est forcément proposé ici.
- Au moment de confirmer, la base revérifie tout dans `reserver_en_ligne` (horaires du jour, congés, fermetures, délai, horizon, grille, rendez-vous déjà pris) et calcule le prix (promotion sur la prestation, options en plus). Le navigateur n'envoie jamais de prix.
- Si le créneau a été pris entre-temps, le module revient au choix du créneau avec les disponibilités rechargées.

## Widget

Le module est aussi affiché sur le site des professionnels, par le widget de réservation (voir `docs/widget.md`) :

- `src/pages/WidgetPage.tsx` affiche le module dans un cadre (`/widget/:clé`), sans en-tête du site, avec `integre` ;
- `presentation` règle ce qui est affiché (titre, étapes, récapitulatif, prestations proposées, durées, descriptions, badges, catégories, message de confirmation) ; sans elle, rien ne change pour la page de réservation ;
- `reserver` remplace la fonction de réservation (le widget passe par `widget_reserver` ; l'aperçu de l'éditeur simule) ;
- `onRecommencer` ajoute « Prendre un autre rendez-vous » à la confirmation ;
- les boutons portent la classe `pr-bouton`, pour que le thème du widget puisse changer leur forme.
