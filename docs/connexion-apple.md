# Connexion avec Apple

Ce guide suppose la connexion avec Google déjà en place (voir `connexion-google.md`) : la page de retour `/connexion/retour`, déjà déclarée dans Supabase, sert aussi à Apple. Tout se configure depuis les sites d'Apple et de Supabase, sans rien installer sur votre machine.

## Avant de commencer : ce qu'Apple impose

- **Un compte Apple Developer Program payant** (99 USD par an). Un compte gratuit ne permet pas de créer les identifiants nécessaires.
- **Une nouvelle clé secrète tous les 6 mois.** Sans renouvellement, la connexion avec Apple cesse de fonctionner du jour au lendemain. Notez la date dans votre agenda dès la première configuration.
- **Pas de nom transmis.** Dans une connexion depuis un site web, Apple ne donne pas le nom de la personne. Prestia le demande donc au retour, avec le choix du profil, sauf s'il a déjà été saisi sur la page d'inscription.
- **Des adresses e-mail masquées.** La personne peut choisir « Masquer mon adresse e-mail ». Prestia reçoit alors une adresse du type `xxxx@privaterelay.appleid.com`, qui fait suivre les messages vers sa vraie boîte, à condition que votre adresse d'expédition soit déclarée chez Apple (étape 4). Sinon, les rappels de rendez-vous n'arrivent pas.

## Fonctionnement dans Prestia

1. La personne clique sur « Continuer avec Apple » (page de connexion ou d'inscription).
2. Apple renvoie la personne vers Supabase, qui la renvoie sur `/connexion/retour`.
3. Pour un nouveau compte :
   - **depuis la connexion**, la personne choisit son profil et indique son nom ;
   - **depuis l'inscription**, le profil coché et le nom saisi sont repris. Si le nom n'a pas été saisi, seul le nom est demandé.
4. La personne arrive dans son espace, ou sur la marketplace pour un client.

Dans la page Compte, la section « Moyens de connexion » affiche Apple avec l'adresse utilisée, même masquée (Apple demande qu'elle reste consultable), et permet de relier ou de retirer Apple.

## 1. Récupérer l'adresse de retour de Supabase

Dans Supabase, ouvrez **Authentication > Sign In / Providers > Apple**. Notez :

- la **Callback URL** : `https://<votre-ref>.supabase.co/auth/v1/callback` ;
- le domaine seul : `<votre-ref>.supabase.co`.

## 2. Apple Developer : identifiants

Sur [developer.apple.com/account](https://developer.apple.com/account), ouvrez **Certificates, Identifiers & Profiles**.

1. **Team ID** : en haut à droite de la page du compte, 10 caractères. Notez-le.
2. **App ID** : dans **Identifiers**, cliquez sur **+**, puis choisissez **App IDs** et **App**.
   - Description : « Prestia ».
   - Bundle ID explicite : par exemple `fr.prestia.app`.
   - Dans **Capabilities**, cochez **Sign in with Apple**.

   C'est l'identifiant auquel Apple rattache votre site. Aucune app n'est à publier : Supabase ne demande que cet identifiant. La documentation d'Apple mentionne une app existante sur l'App Store : si Apple refuse la configuration web, c'est le premier point à vérifier.
3. **Services ID** : dans **Identifiers**, cliquez sur **+**, puis choisissez **Services IDs**.
   - Description : « Prestia sur le web ».
   - Identifier : par exemple `fr.prestia.web`. **C'est le Client ID pour Supabase.**

   Enregistrez, rouvrez le Services ID, cochez **Sign in with Apple** puis cliquez sur **Configure** :
   - Primary App ID : l'App ID de l'étape 2.
   - **Domains and Subdomains** : `<votre-ref>.supabase.co`.
   - **Return URLs** : `https://<votre-ref>.supabase.co/auth/v1/callback`.
4. **Clé** : dans **Keys**, cliquez sur **+**.
   - Nom : « Prestia Sign in with Apple ».
   - Cochez **Sign in with Apple**, cliquez sur **Configure** et choisissez l'App ID.
   - Téléchargez le fichier `AuthKey_XXXXXXXXXX.p8`. **Il n'est téléchargeable qu'une fois** : rangez-le en lieu sûr, hors du projet et hors de Git.
   - Notez le **Key ID** (les 10 caractères du nom du fichier).

## 3. Supabase : activer Apple

1. **Générer la clé secrète.** La page [Login with Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple) de Supabase propose un outil qui fonctionne dans le navigateur (pas dans Safari). Donnez-lui :
   - le Team ID ;
   - le Services ID ;
   - le Key ID ;
   - le fichier `.p8`.

   Il produit une longue clé secrète, valable 6 mois.
2. **Authentication > Sign In / Providers > Apple** : activez Apple.
   - **Client IDs** : le Services ID (`fr.prestia.web`), en **premier** dans la liste. Si une app iPhone s'ajoute un jour, son identifiant viendra après.
   - **Secret Key (for OAuth)** : la clé générée.
   - Enregistrez.
3. **Authentication > URL Configuration** : rien à ajouter, `/connexion/retour` y figure déjà pour Google.
4. Appliquez la migration `20261205090000_connexion_apple.sql`, après celle de Google, par exemple dans **SQL Editor**.

Le bouton « Continuer avec Apple » n'apparaît dans l'application qu'une fois Apple activé dans Supabase.

## 4. E-mails vers les adresses masquées

Prestia envoie des e-mails (rappels, confirmations, réinitialisation du mot de passe). Pour qu'Apple fasse suivre ceux adressés à une adresse `@privaterelay.appleid.com` :

1. Dans **Certificates, Identifiers & Profiles > Services**, ouvrez **Sign in with Apple for Email Communication** et cliquez sur **Configure**.
2. Ajoutez votre domaine d'envoi (celui de `EXPEDITEUR_EMAIL`, par exemple `prestia.fr`) et l'adresse d'expédition exacte (par exemple `bonjour@prestia.fr`). Ajoutez aussi l'adresse d'expédition des e-mails d'authentification de Supabase si elle est différente.
3. Le domaine doit être authentifié par SPF. Comme vos e-mails partent par Brevo, le domaine doit déjà être authentifié chez Brevo (SPF et DKIM). Apple vérifie l'enregistrement SPF du domaine.

Tant que cette étape n'est pas faite, la connexion fonctionne, mais les e-mails vers les adresses masquées sont refusés.

## 5. Logo d'Apple

Apple n'accepte que son logo officiel, jamais redessiné. Téléchargez les fichiers « Sign in with Apple » sur [Apple Design Resources](https://developer.apple.com/design/resources/). Dans la version noire, sur fond blanc, prenez :

- le logo **pour bouton avec texte**, en SVG, enregistré sous `public/marques/apple.svg`. Il est affiché à la hauteur du bouton ; sa marge est incluse dans le fichier, ne la recadrez pas ;
- le logo **seul**, en SVG, enregistré sous `public/marques/apple-icone.svg` (liste des moyens de connexion de la page Compte).

Tant que les fichiers sont absents, le bouton s'affiche sans logo et la page Compte affiche la lettre « A ».

Le bouton respecte déjà les règles d'Apple : fond blanc, titre et contour noirs, titre « Continuer avec Apple », même taille que le bouton Google.

## 6. Essayer

1. Ouvrez `http://localhost:5173/login` et cliquez sur « Continuer avec Apple ».
2. Choisissez « Masquer mon adresse e-mail » : au retour, Prestia demande le profil et le nom.
3. Dans **Authentication > Users**, l'utilisateur apparaît avec l'adresse masquée.

Pour réessayer avec le même identifiant Apple :

- supprimez l'utilisateur dans Supabase ;
- sur un iPhone, ouvrez **Réglages > [votre nom] > Connexion et sécurité > Se connecter avec Apple**, puis arrêtez d'utiliser l'identifiant Apple pour Prestia.

## 7. Tous les 6 mois

1. Régénérez la clé secrète avec le même outil de Supabase, le même fichier `.p8` et les mêmes identifiants.
2. Collez-la dans **Authentication > Sign In / Providers > Apple > Secret Key**.
3. Notez la prochaine échéance.

## Tests

Les tests Vitest couvrent Apple sans rien configurer. Les tests de bout en bout (`e2e/connexionApple.spec.ts`) simulent Apple, mais demandent un Supabase local (Docker), comme tout le dossier `e2e/`.
