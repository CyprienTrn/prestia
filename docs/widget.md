# Widget de réservation

Le widget permet à un professionnel d'afficher la réservation Prestia sur son propre site (WordPress, Wix, Squarespace, Shopify, site fait main…), comme SimplyBook.me ou Calendly. Le client réserve sans quitter le site du pro, et le rendez-vous arrive dans l'agenda Prestia avec les mêmes vérifications que sur la page publique : horaires, congés, délai, prix et promotions.

## Ce que voit le professionnel

Un onglet **Widget de réservation** dans son espace (`/espace/widget`), construit comme « Personnaliser ma page » : les réglages à gauche, un aperçu en direct à droite, sur ordinateur et sur téléphone, et sur un site d'exemple clair ou sombre.

| Onglet | Réglages |
|---|---|
| Intégration | Affichage (dans la page, bouton, bouton flottant) ; texte, taille, icône et position du bouton ; réservation ouverte ou fermée ; sites autorisés |
| Contenu | Titre et sur-titre ; étapes ; récapitulatif latéral ; prestations proposées ; prestation déjà choisie ; durées, descriptions, badges de promotion, catégories ; message après la réservation ; « Prendre un autre rendez-vous » ; mention Prestia |
| Style | 8 modèles ; reprise du style de la page personnalisée ; couleur principale (le texte des boutons s'adapte pour rester lisible) ; ambiance claire ou sombre et fond, dont « celui de votre site » (transparent) ; polices ; coins, boutons, ombres, marges ; largeur ; cadre |
| Code | Code à coller et où le coller ; liens du site, cadre sans script, lien direct, statistiques ; suivi des réservations (30 jours, montant, sites) ; changement de clé |

Les réglages s'enregistrent avec le bouton **Enregistrer** et non automatiquement : le widget est déjà en ligne sur le site du pro, et une modification en cours de saisie ne doit pas y apparaître.

Dans l'aperçu, une réservation est simulée : rien n'est enregistré et un bandeau l'indique.

### Formules

- **Essentiel** : le widget complet, dans tous les modes, avec sa couleur, sa largeur, son cadre et tous les réglages de contenu.
- **Signature** : en plus, le style avancé (modèles, fonds, mode sombre, polices, formes, ombres, marges) et le retrait de la mention « Réservation en ligne par Prestia ».

Tout se règle et se voit en aperçu quelle que soit la formule. Un encart indique ce qui s'appliquera avec Signature. La règle se trouve dans `configEnLigne()` (`src/lib/widget.ts`) : pour ouvrir tout le style à Essentiel, il suffit d'y renvoyer `config` sans condition.

## 1. Mise en place (une seule fois)

### 1.1 Base de données

Dans le tableau de bord Supabase, ouvrez **SQL Editor**. Collez le contenu de `supabase/migrations/20261208090000_widget.sql`, puis cliquez sur **Run**. Ou, depuis votre poste :

```bash
npx supabase db push
```

La migration ajoute :
- la table `widgets_reservation` : une ligne par pro, créée à la première ouverture de l'onglet ;
- trois colonnes à `rendez_vous` : `origine`, `origine_site` et `origine_le` ;
- les fonctions `widget_public`, `widget_reserver`, `mon_widget`, `widget_enregistrer` et `widget_nouvelle_cle`.

La fonction `reserver_en_ligne` n'est pas modifiée.

### 1.2 Le script

`public/widget.js` est servi avec l'application, à l'adresse `https://VOTRE-DOMAINE/widget.js`. Il n'a aucune dépendance et ne passe pas par Vite : il est copié tel quel au déploiement.

Conseil : donnez-lui une durée de cache courte (une heure par exemple), pour que ses corrections arrivent vite chez tous les pros.

### 1.3 L'adresse affichée dans les codes

Les codes à copier utilisent l'adresse de l'application. Par défaut, c'est celle de la page ouverte. Si l'espace pro tourne sur une autre adresse que celle du widget (une préversion, par exemple), indiquez l'adresse publique dans `.env` :

```
VITE_SITE_URL=https://app.prestia.fr
```

### 1.4 Autoriser l'affichage dans un cadre

Le widget s'affiche dans un cadre (iframe) sur un autre site. Si votre hébergeur envoie l'en-tête `X-Frame-Options` ou une règle `frame-ancestors`, il faut l'ouvrir pour les adresses `/widget/*` uniquement.

**Vercel** (`vercel.json`) :

```json
{
  "headers": [
    { "source": "/widget/(.*)", "headers": [{ "key": "Content-Security-Policy", "value": "frame-ancestors *" }] },
    { "source": "/widget.js", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] }
  ]
}
```

**Netlify** (`public/_headers`) :

```
/widget/*
  Content-Security-Policy: frame-ancestors *
/widget.js
  Cache-Control: public, max-age=3600
```

Gardez `X-Frame-Options: DENY` pour le reste de l'application si vous l'utilisez.

L'adresse `/widget/<clé>` doit aussi renvoyer `index.html`, comme toutes les routes de l'application. C'est déjà le cas si les autres pages fonctionnent quand on les recharge.

## 2. Côté professionnel

1. Ouvrir **Widget de réservation** dans l'espace.
2. Régler l'affichage, le contenu et le style en regardant l'aperçu, puis cliquer sur **Enregistrer**.
3. Onglet **Code** : copier le code et le coller sur son site, à l'endroit voulu.

Ensuite, tout se met à jour seul : prestations, horaires, couleurs et textes. Il ne faut recoller le code que dans deux cas, parce que ces réglages sont écrits dans le code :
- après un changement de mode ;
- après un changement d'apparence du bouton.

### Les codes

**Dans la page** :

```html
<div data-prestia-widget="CLÉ"><a href="https://app.prestia.fr/widget/CLÉ">Prendre rendez-vous</a></div>
<script src="https://app.prestia.fr/widget.js" async></script>
```

Le lien de secours reste visible tant que le script n'a pas pris le relais, ou si le site bloque les scripts.

**Bouton** : `data-prestia-bouton="CLÉ"`, avec `data-texte`, `data-couleur`, `data-texte-couleur`, `data-forme`, `data-taille`, `data-icone` et `data-largeur`.

**Bouton flottant** : `data-prestia-flottant="CLÉ"`, avec en plus `data-position` (`droite` ou `gauche`). Le coller une fois, dans le pied de page commun.

**Depuis n'importe quel lien du site** :

```html
<a href="https://app.prestia.fr/widget/CLÉ" data-prestia-ouvrir="CLÉ">Réserver</a>
```

**Sans script** : un `<iframe>` de hauteur fixe, pour les sites qui refusent les scripts.

**Lien direct** : `https://app.prestia.fr/widget/CLÉ` (Instagram, Google, QR code).

### Pour les développeurs du site d'accueil

```js
// Après chaque réservation (statistiques, pixel publicitaire…)
window.addEventListener("prestia:reservation", (e) => {
  // e.detail : cle, prestation, debut, fin, prixCentimes (aucune donnée personnelle)
});

PrestiaWidget.ouvrir("CLÉ"); // ouvre la fenêtre de réservation
PrestiaWidget.fermer();
```

Le script repère aussi les emplacements ajoutés après le chargement de la page (sites dynamiques), et ne crée jamais deux fois le même widget.

## 3. Sécurité et confidentialité

- **Mêmes vérifications que la page publique.** `widget_reserver` appelle `reserver_en_ligne` : créneau, délai, horizon, chevauchements, limite de 5 rendez-vous à venir par adresse, prix calculé par la base. Le navigateur n'envoie jamais de prix.
- **Réservation fermée.** Le widget affiche un message et un lien vers la page Prestia. `widget_reserver` refuse aussi les réservations (`widget_inactif`), même depuis un onglet resté ouvert.
- **Sites autorisés.** Sur un autre site, le widget renvoie vers la page Prestia du pro. C'est un garde-fou contre la copie du code, pas une barrière : la page publique du pro reste réservable par tous de toute façon. Si un site recopie le widget, **Changer de clé** rend l'ancien code inutilisable aussitôt.
- **Messages échangés avec le site d'accueil.**
  - Ils ne portent que la hauteur, l'étape et le résumé du rendez-vous, sans nom, e-mail ni téléphone.
  - Le script vérifie l'origine et la source de chaque message.
  - L'aperçu de l'éditeur n'accepte que les messages de l'application elle-même.
- **Aucune connexion n'est demandée au client** : le widget lit des données publiques et réserve comme un visiteur de la page publique.

## 4. Suivi

L'onglet Code affiche :
- les réservations des 30 derniers jours et leur montant ;
- le total ;
- la date de la dernière réservation ;
- les sites d'origine.

Les annulations ne sont pas comptées. En SQL :

```sql
-- Réservations arrivées par le widget, les plus récentes d'abord
select r.debut, r.prestation_nom, r.cliente_nom, r.prix_centimes, r.origine_site, r.origine_le
from rendez_vous r
where r.origine = 'widget'
order by r.origine_le desc
limit 50;
```

## 5. Essayer en local

1. Lancez l'application : `npm run dev` (port 5173).
2. Ouvrez l'onglet Widget, enregistrez, puis copiez le code.
3. Créez un fichier `essai.html` n'importe où, collez-y le code, puis ouvrez-le avec un petit serveur :
   ```bash
   npx serve .      # puis http://localhost:3000/essai.html
   ```
4. Réservez : le rendez-vous apparaît dans l'agenda, avec `origine = 'widget'` et `origine_site = 'localhost'`.

Pensez à retirer `localhost` des sites autorisés si vous l'y aviez ajouté pour l'essai.

## 6. Tests

| Fichier | Ce qu'il vérifie |
|---|---|
| `supabase/tests/19_widget.test.sql` | Clé, réglages, sites, lecture publique, réservation marquée, widget fermé, suivi, droits, nouvelle clé |
| `src/tests/unitaires/widget.test.ts` | Lecture sûre, modèles, formule, couleurs et contraste, sites autorisés, codes à copier |
| `src/tests/unitaires/widgetScript.test.ts` | `widget.js` dans un site d'une autre origine : cadre, hauteur, messages refusés, boutons, fenêtre, Échap, liens, événements |
| `src/tests/fonctionnels/widget.test.tsx` | Le widget (affichage réglé, formule, réservation, widget fermé, aperçu qui ne réserve pas) et l'onglet de l'espace pro |
| `e2e/widget.spec.ts` | De bout en bout : réglage, code collé sur un vrai autre site, réservation, mode bouton, site non autorisé, widget fermé |
