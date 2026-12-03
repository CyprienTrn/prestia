# Marketplace, carte des pros et logo

## Ce qui change

**Marketplace (`/`)**
- Accueil graphique : promesse, recherche par ville, code postal ou nom, bouton « Autour de moi », raccourcis vers les villes, collage des vraies réalisations des pros.
- Résultats en fiches (photos, lieu, spécialités, prix de départ, promotion), filtres par spécialité et lieu, tri (recommandés, prix, distance, nouveaux).
- La recherche se retrouve dans l'adresse de la page (`/?q=Tours&lieu=domicile`) : elle peut être partagée.
- Carte : à côté de la liste sur ordinateur, avec un bouton Liste / Carte sur téléphone.
- Sections « Comment ça marche », villes, appel aux pros et pied de page.
- Une seule requête charge tout l'annuaire (`marketplace_annuaire`), contre une par pro auparavant.

**Carte** (MapLibre et fond OpenFreeMap : gratuit, sans clé ni cookie)
- Pastille avec le prix de départ pour chaque pro, regroupements au dézoom, fiche du pro au clic.
- Une fiche survolée dans la liste allume son repère.
- « Suivre la carte » : la liste se limite à la zone affichée.
- **Adresse affichée par le pro** : point précis.
- **Adresse masquée** (à domicile, ou choix du pro) : seule la commune est géocodée. Le point est décalé de 250 m à 1,15 km, toujours dans la même direction pour un même pro, et dessiné comme une zone en pointillés. L'adresse exacte n'est jamais envoyée au géocodage ni stockée en coordonnées.
- **Pro qui se déplace** : son rayon d'intervention est dessiné.
- Dès qu'un pro change d'adresse ou la masque, son point est effacé dans la même seconde, puis recalculé.

**Logo**
- Logo et icône redessinés en vectoriel à partir de vos trois images : police Fraunces (taille optique 84, graisse 630, adoucissement 25), « i » sans point, goutte corail. Ils restent nets à toutes les tailles.
- `Logo` (en-têtes, connexion, espace pro) : mêmes propriétés qu'avant (`href`). Les lettres prennent la couleur du texte autour : encre sur fond clair, blanc sur fond prune, comme vos deux versions. `ton="blanc"` ou `ton="encre"` pour imposer une couleur.
- Également ajouté sur l'écran de chargement, le pied de la page publique, la carte de fidélité, la mention du widget, l'aperçu Google, le pied de page du site, l'en-tête des e-mails (image `logo-email.png`) et les six modèles d'e-mails d'authentification.

## Installation

### 1. Dépendance

```bash
npm install maplibre-gl@5
```

Elle n'est chargée qu'à l'affichage de la carte (environ 285 Ko compressés), pas à l'ouverture du site.

### 2. Base de données

Appliquez `supabase/migrations/20261212090000_marketplace.sql`.

Importez d'abord le lot SEO s'il n'est pas déjà en place : la marketplace utilise `useSeo` et `VillesPopulaires`.

### 3. Géocodage des pros

```bash
supabase secrets set CRON_CLE=$(openssl rand -hex 32)
supabase functions deploy geocoder-pros --no-verify-jwt
```

Premier passage à la main : il traite 25 pros par appel. Relancez-le jusqu'à `"traites": 0`.

```bash
curl -s -X POST "https://<votre-projet>.supabase.co/functions/v1/geocoder-pros" -H "x-cron-cle: <CRON_CLE>"
```

Ensuite, automatiquement tous les quarts d'heure. Activez d'abord `pg_cron` et `pg_net` (Database > Extensions), puis lancez dans le SQL Editor :

```sql
select cron.schedule(
  'prestia-geocodage',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<votre-projet>.supabase.co/functions/v1/geocoder-pros',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-cle', '<CRON_CLE>'),
    body := '{}'::jsonb
  );
  $$
);
```

Le service utilisé est celui de la Géoplateforme de l'IGN (`data.geopf.fr/geocodage`), qui remplace l'ancienne API Adresse : gratuit, sans clé. Une adresse introuvable est placée à la commune. Après 5 échecs, le pro n'est plus retenté jusqu'à ce que son adresse change.

### 4. Icônes et `index.html`

Copiez le contenu de `public/` :
- `favicon.svg`, `favicon.ico`
- `apple-touch-icon.png`
- `icone-192.png`, `icone-512.png`, `icone-maskable-512.png`
- `site.webmanifest`
- `logo-prestia.svg`, `logo-prestia-blanc.svg`
- `logo-email.png`
- `og-prestia.jpg`

Puis, dans le `<head>` de `index.html` :

```html
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />
<meta name="theme-color" content="#7A2E4D" />
```

### 5. Fond de carte (facultatif)

Par défaut : `https://tiles.openfreemap.org/styles/positron`. Les couleurs sont accordées à la charte au chargement. OpenFreeMap est gratuit et sans limite, mais fourni sans garantie. Pour un service avec engagement, MapTiler ou Stadia par exemple, indiquez leur style :

```
VITE_CARTE_STYLE=https://api.maptiler.com/maps/dataviz/style.json?key=<clé>
```

Les crédits OpenStreetMap restent affichés sur la carte (bouton « i »), comme l'exige la licence.

## Fichiers qui ne sont plus utilisés

- `src/components/marketplace/MarketplaceSearch.tsx` et `ProCard.tsx` ne sont plus affichés par la marketplace. `ProCard` reste couvert par le test des promotions : vous pouvez supprimer les deux fichiers et ce test quand vous le souhaitez.
- `getPros()` n'est plus appelée par la marketplace.

## Tests

- `supabase/tests/23_marketplace.test.sql` (27) : annuaire, positions, adresses masquées, droits.
- `src/tests/unitaires/marketplace.test.ts` (21) : recherche, filtres, tri, géométrie, tracés du logo.
- `src/tests/unitaires/geocodage.test.ts` (10) : requêtes IGN, repli à la commune, échecs.
- `src/tests/fonctionnels/marketplace.test.tsx` (15), `cartePros.test.tsx` (8) et `marque.test.tsx` (8).
- `e2e/marketplace.spec.ts` (7).
