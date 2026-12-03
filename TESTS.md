# Tests de Prestia

Trois niveaux, du plus rapide au plus complet. Aucun ne touche à la base hébergée.

| Niveau | Outil | Ce qui est vérifié | Commande | Durée |
|---|---|---|---|---|
| Unitaires | Vitest | Calculs purs : horaires, créneaux, prix, fidélité, notifications, textes | `npm test` | ~5 s |
| Fonctionnels | Vitest + Testing Library | Écrans complets avec un faux Supabase : cloche, menu, messagerie, fidélité, horaires, page publique | `npm test` | (inclus) |
| Base de données | pgTAP | Règles d'accès, déclencheurs et fonctions SQL des 4 migrations | `npm run test:db` | ~2 s |
| Bout en bout | Playwright | Parcours réels dans le navigateur, branchés sur Supabase local, deux comptes à la fois | `npm run test:e2e` | ~3 min |

Résultats dans le bac à sable : **178 tests Vitest et 126 tests pgTAP au vert**. Les 30 parcours Playwright sont prêts mais n'ont pas pu tourner ici (pas de Docker) : prévoyez d'ajuster quelques sélecteurs au premier lancement.

---

## 1. Installation (une fois)

```bash
npm i -D vitest@^3.2 @vitest/coverage-v8@^3.2 jsdom@^26 @testing-library/react@^16 @testing-library/dom@^10 @testing-library/user-event@^14 @testing-library/jest-dom@^6 @playwright/test@^1.55 supabase@^2
npx playwright install chromium
```

`@vitejs/plugin-react` est déjà dans le projet. Si vous utilisez `@vitejs/plugin-react-swc`, changez l'import en tête de `vitest.config.ts`.

### Scripts à ajouter dans `package.json`

```json
"test": "vitest run",
"test:watch": "vitest",
"test:couverture": "vitest run --coverage",
"test:db": "supabase test db",
"test:e2e": "playwright test",
"test:e2e:ui": "playwright test --ui",
"test:tout": "npm test && npm run test:db && npm run test:e2e"
```

### À ajouter dans `.gitignore`

```
couverture/
e2e/.auth/
e2e/resultats/
e2e/rapport/
```

---

## 2. Tests unitaires et fonctionnels

```bash
npm test               # une fois
npm run test:watch     # relance à chaque modification
npm run test:couverture  # rapport HTML dans couverture/
```

- `src/tests/outils/setup.ts` remplace **partout** `@/lib/supabase` par un faux client et `@/hooks/useAuth` par une session simulée. Aucun appel réseau n'est possible.
- Dans un test : `connecter("pro")`, `connecter("client")`, puis `sb.repondreRpc("mes_notifications", ok([...]))` ou `sb.repondreTable("messages", (requete) => ...)`. `sb.emettre("messages", { new: ... })` simule un événement temps réel.
- `rendre(<Composant />, { route, chemin, precedentes })` fournit React Query et le routeur ; `adresse()` donne l'URL courante.
- `getOrCreateMyPro` est remplacé test par test (`vi.mock("@/lib/supabaseService", …)`), le reste de votre service reste le vrai.

Les tests sont dans `src/` : ils sont vérifiés par `tsc` lors du `npm run build` (compatibles `strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`). Pour les exclure du build, ajoutez `"exclude": ["src/tests"]` à `tsconfig.app.json`.

---

## 3. Tests de la base (pgTAP)

```bash
npx supabase start     # Docker doit tourner
npm run test:db
```

- Un fichier par domaine dans `supabase/tests/` : horaires, messagerie, fidélité, notifications.
- Chaque fichier tourne dans une transaction annulée à la fin : la base locale reste intacte.
- `supabase/tests/outils/initialiser.psql` fournit `tests.connecter(id)`, `tests.anonyme()`, `tests.admin()` et des fabriques (`tests.creer_compte`, `tests.creer_pro`, `tests.creer_rdv`…).
- Dans une transaction, `now()` ne bouge pas : pour simuler du temps qui passe, reculez une date (voir la lecture du client dans `02_messagerie.test.sql`).

---

## 4. Tests de bout en bout (Playwright)

```bash
npx supabase start
npm run test:e2e                  # ordinateur + parcours @mobile sur téléphone
npx playwright test --project=ordinateur messagerie   # un seul fichier
E2E_SANS_RESET=1 npm run test:e2e # sans remise à zéro de la base (plus rapide)
npx playwright show-report e2e/rapport
```

Ce qui se passe à chaque lancement :

1. `playwright.config.ts` lit l'adresse et les clés avec `supabase status`, et **refuse toute adresse qui n'est pas locale**.
2. Vite démarre sur le port 5174 avec ces variables, qui l'emportent sur vos fichiers `.env`.
3. `e2e/preparation.setup.ts` remet la base à zéro (`supabase db reset`), crée 3 comptes (un pro, deux clients), la fiche pro « Atelier Camille » (`/pros/atelier-e2e`), deux prestations, puis enregistre une session par compte.
4. Chaque test ouvre les navigateurs déjà connectés (`connecter("pro")`, `connecter("client")`…). Toute requête vers un `*.supabase.co` est bloquée et fait échouer le test.

### Points à vérifier au premier lancement

- **Nom des variables Vite** : la configuration passe `VITE_SUPABASE_URL` et la clé sous trois noms courants (`VITE_SUPABASE_ANON_KEY`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_KEY`). Gardez celui que lit votre `src/lib/supabase.ts`.
- **Clé de session** : si votre client Supabase définit un `storageKey`, indiquez-le dans `E2E_CLE_SESSION`.
- **Table `pros`** : la préparation crée la fiche avec `user_id`, `slug` et `nom`. Si votre table exige d'autres colonnes, complétez l'insertion dans `preparation.setup.ts`.
- **Noms de colonnes** : si vous avez renommé des colonnes ou tables (par exemple `cliente_nom`, `clientes`), changez-les dans `SCHEMA` (`e2e/outils/donnees.ts`) et dans `supabase/tests/outils/initialiser.psql`.
- **Textes** : les tests ciblent les textes des versions que je vous ai livrées. Là où vous avez modifié un libellé (passage au masculin, par exemple), adaptez le sélecteur concerné ; les tests évitent déjà les mots genrés quand c'est possible.

---

## 5. Couverture par fonctionnalité

| Fonctionnalité | Unitaires | Fonctionnels | Base | Bout en bout |
|---|---|---|---|---|
| Horaires par jour, pauses, exceptions, créneaux | 45 | 12 | 9 | 3 |
| Messagerie, blocage, signalement | 11 | 16 | 44 | 4 |
| Fidélité : programme, cartes, bons | 24 | 16 | 44 | 3 |
| Notifications, réglages, rappels | 11 | 13 | 29 | 5 |
| En-tête, menu du compte, navigation de l'espace | 3 | 12 | – | 4 |
| Page publique : retour, bandeau du propriétaire | – | 9 | – | 3 |
| Prix, durées, dates | 6 | – | – | – |
| **Total** | **100** | **78** | **126** | **22** (+ 7 rejoués sur mobile) |

Pas encore couverts : la réservation elle-même (`reserver_creneau`, page `/pros/:slug/reserver`), la connexion et l'inscription, les pages Agenda, Clients, Prestations, Portfolio et Réglages.
