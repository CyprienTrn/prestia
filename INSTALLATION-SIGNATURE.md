# Page Signature : installation

## 1. Base de données

Ajoutez la migration `supabase/migrations/20261126090000_page_signature.sql` et appliquez-la (`npx supabase db push`, ou collez-la dans l'éditeur SQL du dashboard).

Elle crée :

| Table / fonction | Rôle |
| --- | --- |
| `abonnements` | Formule de chaque pro (`essentiel` par défaut quand il n'y a pas de ligne, `signature` sinon). Écriture réservée à l'administrateur. |
| `pages_signature` | `brouillon` (modifiable par le pro) et `publie` (écrit uniquement par la fonction de publication). |
| `demandes_formule` | Demandes d'activation envoyées depuis l'éditeur (une par jour au plus). |
| `ma_formule()`, `publier_page_signature()`, `retirer_page_signature()`, `page_signature_publique(pro)`, `demander_formule(formule, message)` | Fonctions appelées par le front. |

### Activer Signature pour un pro

```sql
insert into abonnements (pro_id, formule)
values ('<id du pro>', 'signature')
on conflict (pro_id) do update set formule = excluded.formule, maj_at = now();
```

Avec une date de fin : ajoutez `jusqua = '2027-01-31'`. Passée cette date, la page publique revient seule au mode simple.

### Voir les demandes en attente

```sql
select d.created_at, d.pro_id, d.formule, d.message
from demandes_formule d
where not d.traitee
order by d.created_at desc;

-- Une fois traitée :
update demandes_formule set traitee = true where id = '<id de la demande>';
```

### Fin d'abonnement

Remettez `formule = 'essentiel'` (ou supprimez la ligne). La page publique redevient la page simple immédiatement, les réglages et la dernière version publiée sont gardés : si le pro se réabonne, sa page revient telle qu'elle était.

## 2. Routes (`src/App.tsx`)

```tsx
import { PersonnaliserPage } from "@/pages/espace/PersonnaliserPage";
import { ApercuSignaturePage } from "@/pages/ApercuSignaturePage";

// Dans le bloc de l'espace pro, protégé par <RoutePro /> :
<Route path="personnaliser" element={<PersonnaliserPage />} />

// Au premier niveau, hors de la mise en page de l'espace (c'est le contenu du cadre d'aperçu) :
<Route path="/apercu-signature" element={<ApercuSignaturePage />} />
```

`/apercu-signature` vérifie elle-même que le compte est pro : pas besoin de `RoutePro` autour.

## 3. Navigation (`src/components/espace/EspaceNav.tsx`)

Ajoutez une entrée vers `/espace/personnaliser`, libellée « Personnaliser ma page », juste après « Ma page publique » si vous l'avez. Le lien « Réglages du mode simple » de l'éditeur pointe vers `/espace/reglages` : ajustez-le dans `PersonnaliserPage.tsx` si votre écran de réglages actuel a une autre adresse.

## 4. `PagePublique.tsx`

Le fichier livré part de ma version. Si vous l'avez modifié depuis, comparez avant de remplacer. Les changements :

- lecture de `page_signature_publique` (attendue avant d'afficher, pour éviter un clignement simple puis Signature) ;
- export de `ContenuPagePublique`, réutilisé par l'aperçu ;
- rendu par `PageSignature` quand une version publiée existe et que la formule est active ;
- titres de section personnalisables (`TitreSection`) ;
- barre ordinateur : nom de l'atelier qui ne se tronque plus, liens sur une ligne.

## 5. Tests

```bash
npm test                 # Vitest : 282 tests
npm run test:db          # pgTAP : 179 tests (Docker)
npm run test:e2e         # Playwright (Docker + supabase start)
```

Nouveaux fichiers : `src/tests/unitaires/pageSignature.test.ts`, `src/tests/fonctionnels/pageSignature.test.tsx`, `personnaliser.test.tsx`, `apercuSignature.test.tsx`, `supabase/tests/07_page_signature.test.sql`, `e2e/personnaliser.spec.ts`. Le spec e2e modifie la formule du pro de test et remet tout à zéro à la fin.
