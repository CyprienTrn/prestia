# Connexion avec Google

Ce guide couvre la configuration de Google et de votre projet Supabase hébergé, puis le logo. Le bouton est déjà en place dans `LoginPage.tsx` et `SignupPage.tsx`.

Il n'y a rien à installer sur votre machine : Google et Supabase se configurent depuis leurs sites. Pendant le développement, l'application tourne sur `http://localhost:5173` et utilise directement votre projet Supabase en ligne.

## Fonctionnement

1. La personne clique sur « Continuer avec Google » (page de connexion ou d'inscription).
2. Google renvoie la personne vers Supabase, qui la renvoie à son tour sur `/connexion/retour` dans l'application. La session s'ouvre.
3. Si le compte vient d'être créé par Google, la personne choisit son profil : « Je suis professionnel » ou « Je suis client ». Ce choix est définitif.
   - Depuis la page d'inscription, le profil déjà coché est appliqué sans redemander.
   - Un compte déjà inscrit par e-mail avec la même adresse est relié automatiquement par Supabase : il garde son rôle, rien n'est demandé.
4. La personne arrive à destination :
   - la page qu'elle avait demandée ;
   - sinon, pour un professionnel, sa page d'arrivée (agenda par défaut) ;
   - sinon, pour un client, la marketplace.

Dans la page Compte, la section « Moyens de connexion » permet de relier ou de retirer Google.

## 1. Récupérer l'adresse de retour de Supabase

Dans le tableau de bord Supabase, ouvrez **Authentication > Sign In / Providers > Google**. La page affiche une **Callback URL**, de la forme :

```
https://<votre-ref>.supabase.co/auth/v1/callback
```

Copiez-la : Google en a besoin à l'étape suivante. Laissez cette page ouverte, vous y reviendrez.

## 2. Google Cloud

Dans [console.cloud.google.com](https://console.cloud.google.com), créez un projet « Prestia », puis ouvrez **Google Auth Platform**.

- **Branding** : nom « Prestia », e-mail d'assistance, page d'accueil de votre site. Dans **Domaines autorisés**, ajoutez `supabase.co`, ainsi que votre propre domaine une fois le site en ligne.
- **Audience** : « Externe ». Tant que l'application est « En test », seuls les comptes Google ajoutés comme testeurs peuvent se connecter : ajoutez le vôtre pour essayer. Passez-la « En production » à l'ouverture au public.
- **Data Access** : ajoutez `openid`. Les accès e-mail et profil sont présents par défaut. Ce sont des accès non sensibles, ils ne demandent pas de vérification longue.
- **Clients**, puis **Créer un client**, de type **Application Web** :
  - **Origines JavaScript autorisées** :
    - `http://localhost:5173` (votre application en développement)
    - `https://votre-domaine.fr` (à ajouter quand le site sera en ligne)
  - **URI de redirection autorisés** : uniquement la Callback URL copiée à l'étape 1, `https://<votre-ref>.supabase.co/auth/v1/callback`.
  - Gardez l'**ID client** et le **code secret**.

Le code secret ne va que dans Supabase. Ne le mettez jamais dans le `.env` de l'application : tout ce qui commence par `VITE_` est visible dans le navigateur.

## 3. Supabase

- **Authentication > Sign In / Providers > Google** : activez Google, collez l'ID client et le code secret, puis enregistrez.
- **Authentication > URL Configuration** :
  - **Site URL** : votre adresse principale (`http://localhost:5173` tant que le site n'est pas en ligne).
  - **Redirect URLs**, ajoutez :
    - `http://localhost:5173/connexion/retour`
    - `https://votre-domaine.fr/connexion/retour` (quand le site sera en ligne)

  Sans ces adresses, Supabase renvoie la personne sur la Site URL au lieu de la page de retour, et le choix du profil n'apparaît pas.
- Facultatif : **Allow manual linking** (dans les réglages de Sign In / Providers). Ce réglage permet de relier Google depuis la page Compte. Sans lui, le bouton « Relier » affiche « La liaison de comptes n'est pas encore activée ».
- Appliquez la migration `20261204090000_connexion_google.sql` comme vos autres migrations, par exemple en collant son contenu dans **SQL Editor**.

Le bouton n'apparaît dans l'application que lorsque Google est activé dans Supabase : l'application lit les réglages publics de l'authentification de votre projet.

Si votre serveur de développement utilise un autre port que 5173, remplacez-le partout : dans les origines JavaScript de Google et dans les Redirect URLs de Supabase.

## 4. Logo de Google

Les règles de Google imposent leur logo officiel (le « G » en couleurs) sur le bouton. Téléchargez `signin-assets.zip` depuis la page [Sign in with Google Branding Guidelines](https://developers.google.com/identity/branding-guidelines). Enregistrez la version SVG du « G » seul sous `public/marques/google.svg`.

Tant que le fichier est absent, le bouton s'affiche sans logo.

## 5. Essayer

1. Lancez l'application (`npm run dev`) et ouvrez `http://localhost:5173/register`.
2. Cochez « Prothésiste », puis cliquez sur « Continuer avec Google » avec un compte Google déclaré comme testeur.
3. Vous revenez sur l'application, dans votre espace pro.
4. Pour tester le choix du profil, passez par `http://localhost:5173/login` avec un autre compte Google, encore jamais utilisé sur Prestia.

Pour recommencer avec le même compte Google, supprimez l'utilisateur dans **Authentication > Users**.

## Pages concernées

- **Connexion** (`LoginPage.tsx`) : le bouton est au-dessus du formulaire. Un nouveau compte choisit son profil au retour de Google.
- **Inscription** (`SignupPage.tsx`) : le bouton est sous le choix « Client / Prothésiste ». Le profil coché part avec Google et s'applique au retour, sans redemander. La valeur `"cliente"` de la page est convertie en `client` pour la base, et `user_metadata.role` reçoit `"cliente"` comme pour une inscription par e-mail.

Le séparateur « ou avec votre e-mail » est sous le bouton. Pour le placer au-dessus, passez `separateur="avant"` ; pour le retirer, `separateur="aucun"`.

## Tests

Les tests Vitest n'ont besoin ni de Google ni de Supabase.

Les tests de bout en bout (`e2e/connexionGoogle.spec.ts`) simulent Google, mais ils demandent un Supabase local (Docker), comme tout le dossier `e2e/`. Ils ne s'exécutent pas sur votre projet hébergé, et c'est voulu : ils créent et suppriment des comptes. Sans Docker, ils ne tournent pas.

## Ajouter un fournisseur plus tard (Facebook…)

Apple est déjà en place : voir `connexion-apple.md`.

1. Activez-le dans Supabase, avec ses identifiants. Déclarez chez le fournisseur la même Callback URL Supabase.
2. Dans `src/lib/connexionSociale.ts`, ajoutez-le au type `Fournisseur`, à `FOURNISSEURS` (nom, logos, apparence, nom transmis ou non) et à `ORDRE_FOURNISSEURS`.
3. Déposez son logo officiel dans `public/marques/`.

Les boutons, la page de retour, le choix du profil et la page Compte suivent sans autre changement.
