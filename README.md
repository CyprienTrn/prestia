# Prestia — front web (React + Vite)

Application React (Vite + TypeScript + React Router + Tailwind CSS v4) de Prestia Booking, issue des maquettes et de la charte graphique.
Les données applicatives sont chargées depuis Supabase.

## Lancer le projet

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # vérification TypeScript + build dans dist/
npm run preview    # sert le build de production
npm run lint
```

Node 20 ou plus récent.

## Les écrans

| URL | Écran | Pour qui |
| --- | --- | --- |
| `/` | Marketplace : recherche par ville + filtres par spécialité | Client |
| `/pros/atelier-lea` | Page publique du professionnel : prestations, réalisations, infos | Client |
| `/pros/atelier-lea/reserver?prestation=pose-gel` | Réservation sans compte : créneau → coordonnées → confirmation | Client |
| `/espace/agenda` | Agenda semaine / jour, résumé du jour, détail d'un rendez-vous | Pro |
| `/espace/clientes`, `/prestations`, `/horaires`, `/portfolio`, `/reglages` | Emplacements « à maquetter » | Pro |

Les dates de l'agenda et des réservations utilisent l'heure courante.

## Organisation

```
index.html                   point d'entrée (titre, description, favicon)
src/
  main.tsx                   polices + BrowserRouter
  App.tsx                    toutes les routes
  index.css                  charte graphique (tokens Tailwind v4 dans @theme)
  pages/                     un composant par écran (MarketplacePage, ProPublicPage, ReserverPage, espace/…)
  components/
    ui/                      Button, IconButton, Pill, Badge, Field, Icon, NailPhoto
    marketplace/             SiteHeader, MarketplaceSearch, ProCard
    pro/                     PrestationPicker, ShareButton
    booking/BookingFlow.tsx  les 3 étapes de réservation
    espace/                  EspaceNav, WeekAgenda
    ScrollManager.tsx        retour en haut / défilement vers l'ancre à chaque navigation
  hooks/useTitle.ts          titre de l'onglet par page
  lib/
    types.ts                 types métier (préfigurent les tables Supabase)
    supabaseService.ts       accès aux données Supabase
    format.ts                prix, durées, dates en français
```

L'alias `@/` pointe vers `src/` (configuré dans `vite.config.ts` et `tsconfig.app.json`).

## La charte dans le code

Les couleurs, typographies, rayons et l'ombre sont déclarés une seule fois dans `src/index.css` (`@theme`). Tailwind en génère les classes : `bg-prune`, `text-ink-muted`, `border-line`, `bg-prune-soft`, `font-display`, `text-title-1`, `text-label`, `rounded-md`, `shadow-card`…

Règles reprises de la charte :
- un seul `<Button>` en variante `primary` (prune) par écran ;
- `corail` uniquement en décoration, jamais pour du texte sur fond clair ;
- la page publique n'affiche que la zone (quartier/ville), jamais l'adresse exacte.

Les polices Fraunces et DM Sans sont **auto-hébergées** via `@fontsource-variable` : aucun appel aux serveurs de Google.

## Mise en ligne

C'est une application monopage (SPA) : le serveur doit renvoyer `index.html` pour toutes les URL, sinon un rechargement sur `/pros/atelier-lea` donne une 404.

Avec nginx :

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

Netlify, Vercel ou Cloudflare Pages gèrent ce cas avec une règle de réécriture vers `/index.html`.

À savoir : en SPA, le contenu des pages publiques est généré dans le navigateur. Google sait l'indexer, mais moins bien qu'une page rendue côté serveur. Si le référencement de la marketplace devient prioritaire, ces pages-là pourront être pré-rendues plus tard.

## Configuration Supabase

Installer le client : `npm install @supabase/supabase-js`, puis créer `src/lib/supabase.ts` avec `createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)` et un fichier `.env.local`.

Les accès aux données passent par `src/lib/supabaseService.ts` :

| Fonction actuelle | Remplacement prévu |
| --- | --- |
| `getPros()` / `getPro(slug)` | `select` sur `pros` avec `prestations` et `realisations` |
| `getCreneaux(pro, date, duree)` | fonction Postgres en RPC qui calcule les créneaux libres (horaires, exceptions, rendez-vous, délai minimum) |
| Confirmation dans `BookingFlow` (`confirmer`) | RPC `reserver_creneau` : revérifie le créneau en transaction (contrainte d'exclusion anti double réservation), crée le client et le rendez-vous, déclenche l'e-mail |
| `getAgendaSemaine(lundi)` | `select` sur `rendez_vous` et `indisponibilites` de la pro connectée (RLS) |
| `src/pages/espace/EspaceLayout.tsx` | vérification de session Supabase Auth + redirection vers `/connexion` |

Les fonctions d'accès sont asynchrones et les pages utilisent TanStack Query (`useQuery`) pour gérer le chargement, les erreurs et le cache.

Les photos (`NailPhoto`) sont des emplacements : elles seront remplacées par des images servies depuis Supabase Storage.

## Pas encore fait

- Boutons sans action réelle : « Nouveau rendez-vous », « Bloquer un créneau », « Déplacer », « Annuler », « Ajouter à mon calendrier », « Mes rendez-vous ».
- Écrans pro restants (clients, prestations, horaires, portfolio, réglages), connexion / inscription.
- Option nail art : affichée sur la page publique, pas encore sélectionnable dans la réservation.
