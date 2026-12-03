# Mettre Prestia en ligne avec Cloudflare Pages

Ce guide part de zéro : mettre le code sur GitHub, le publier avec Cloudflare Pages, puis brancher le nom de domaine acheté chez Hostinger. Il se termine par les réglages à mettre à jour chez Supabase, Google, Apple, Stripe et Brevo une fois le site en ligne.

Comptez environ une heure, plus le temps que le changement de domaine se propage (de quelques minutes à 24 heures).

Dans tout le guide, remplacez `votre-domaine.fr` par votre domaine.

---

## 1. Ce qui est mis en ligne

Prestia a deux parties :

- **Le site** : les pages que voient les visiteurs et les pros. `npm run build` le transforme en fichiers statiques, dans le dossier `dist/`. C'est lui que Cloudflare Pages héberge.
- **Le moteur** : la base de données, les comptes, les fonctions (paiement, e-mails). Il est déjà en ligne chez Supabase : ce guide n'y touche pas, sauf pour lui indiquer la nouvelle adresse du site (section 7).

Cloudflare Pages copie le site sur ses serveurs du monde entier, fournit le HTTPS, et republie le site à chaque modification envoyée sur GitHub.

```
GitHub (votre code)  →  Cloudflare Pages (construit et sert le site)  →  votre-domaine.fr
                                                     │
                                                     └→  Supabase (base, comptes, fonctions)
```

## 2. Avant de commencer

- **Le build doit réussir sur votre machine.** Lancez `npm run build` dans le dossier du projet. S'il échoue, Cloudflare échouera de la même façon : corrigez d'abord les erreurs affichées.
- **Un compte GitHub** ([github.com](https://github.com/signup)), gratuit.
- **Un compte Cloudflare** ([dash.cloudflare.com](https://dash.cloudflare.com/sign-up)), gratuit.
- **Votre accès Hostinger** (hPanel), où se trouve le domaine.
- **Git** installé sur la machine. Dans un terminal PowerShell :

  ```powershell
  winget install --id Git.Git -e
  ```

  Fermez puis rouvrez VS Code après l'installation.

## 3. Mettre le code sur GitHub

Cloudflare récupère le code sur GitHub. Le dépôt doit être **privé**.

Vérifiez d'abord que le fichier `.gitignore` contient bien la ligne `.env` : vos clés restent sur votre machine et ne partent pas sur GitHub. Elles se règlent dans Cloudflare (section 4.3).

Le plus simple passe par VS Code :

1. Ouvrez le panneau **Contrôle de code source** (l'icône des branches, à gauche), puis cliquez sur **Publier sur GitHub**.
2. Connectez votre compte GitHub si VS Code le demande.
3. Choisissez **Publier dans un dépôt privé**, avec le nom `prestia`.
4. VS Code propose les fichiers à envoyer : vérifiez que `.env`, `node_modules` et `dist` n'en font pas partie, puis validez.

Le code est sur GitHub. Par la suite, chaque modification s'envoie depuis le même panneau : décrivez-la, cliquez sur **Valider**, puis sur **Synchroniser**.

<details>
<summary>La même chose en ligne de commande</summary>

Créez d'abord un dépôt **privé** et vide nommé `prestia` sur [github.com/new](https://github.com/new), puis :

```powershell
git init
git add .
git status          # .env, node_modules et dist ne doivent pas apparaître
git commit -m "Première version en ligne"
git branch -M main
git remote add origin https://github.com/<votre-compte>/prestia.git
git push -u origin main
```

</details>

## 4. Créer le projet Cloudflare Pages

### 4.1 Relier GitHub

1. Dans Cloudflare, ouvrez **Workers & Pages**, puis **Créer**, et choisissez l'onglet **Pages**.
2. **Importer un dépôt Git existant**, puis connectez GitHub. GitHub demande quels dépôts Cloudflare peut lire : choisissez seulement `prestia`.
3. Sélectionnez le dépôt `prestia`, puis **Commencer la configuration**.

### 4.2 Réglages du build

| Réglage | Valeur |
|---|---|
| Nom du projet | `prestia` (il donne l'adresse provisoire `prestia.pages.dev`) |
| Branche de production | `main` |
| Préréglage du framework | **React (Vite)** |
| Commande de build | `npm run build` |
| Répertoire de sortie | `dist` |
| Répertoire racine | laissez vide |

Ne cliquez pas encore sur **Enregistrer et déployer** : ajoutez d'abord les variables (4.3), sinon le premier site sera vide.

### 4.3 Variables d'environnement

Ouvrez **Variables d'environnement** sur la même page (ou, plus tard, **Paramètres → Variables et secrets**), et ajoutez :

| Nom | Valeur | Rôle |
|---|---|---|
| `NODE_VERSION` | `22` | Version de Node utilisée pour le build. |
| `VITE_SUPABASE_URL` | la même que dans votre `.env` | Adresse de votre projet Supabase. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | la même que dans votre `.env` | Clé publique de Supabase. |
| `VITE_SITE_URL` | `https://votre-domaine.fr` | Adresse officielle : référencement Google et codes du widget. Production seulement. |
| `VITE_CARTE_STYLE` | seulement si vous l'utilisez dans `.env` | Fond de carte de la marketplace. |

Deux règles à retenir :

- **Ces valeurs sont lues pendant le build.** Après en avoir changé une, il faut redéployer (section 9) pour qu'elle s'applique.
- **Tout ce qui commence par `VITE_` est visible dans le navigateur.** N'y mettez jamais une clé secrète : la clé `service_role` de Supabase et les clés Stripe restent dans les secrets de Supabase.

### 4.4 Premier déploiement

Cliquez sur **Enregistrer et déployer**. Cloudflare installe les dépendances, lance `npm run build` et publie `dist/`. Comptez deux à trois minutes.

Ouvrez ensuite `https://prestia.pages.dev` (l'adresse exacte est affichée) et vérifiez :

- la page d'accueil s'affiche ;
- rechargez une page profonde, par exemple `/espace/agenda` : elle doit s'afficher, pas une erreur 404 ;
- la connexion par e-mail et mot de passe fonctionne.

La connexion Google, le paiement et les liens des e-mails pointent encore vers l'ancienne adresse : c'est normal, la section 7 s'en charge.

Bon à savoir :

- **Les pages de l'application.** Cloudflare renvoie `index.html` pour toute adresse inconnue, tant que le site ne contient pas de fichier `404.html`. N'en ajoutez pas dans `public/`.
- **Les en-têtes HTTP.** Le fichier `public/_headers` est déjà en place. Il autorise l'affichage du widget sur le site des pros (voir `docs/widget.md`) et règle la durée de cache des fichiers.

## 5. Confier le domaine Hostinger à Cloudflare

Pour que `votre-domaine.fr` (sans `www`) mène au site, Cloudflare doit gérer le DNS du domaine, c'est-à-dire l'annuaire qui dit où se trouve chaque adresse. **Le domaine reste acheté chez Hostinger**, et son renouvellement aussi : seul l'annuaire change de main.

### 5.1 Ajouter le domaine dans Cloudflare

1. Tableau de bord Cloudflare : **Ajouter un domaine** (ou **Ajouter un site**).
2. Saisissez `votre-domaine.fr`, laissez l'analyse rapide des enregistrements DNS cochée, puis continuez.
3. Choisissez l'offre **Free**.
4. Cloudflare affiche les enregistrements qu'il a trouvés chez Hostinger. Passez-les en revue avec le tableau ci-dessous.

| Enregistrement | Ce qu'il fait | Que faire |
|---|---|---|
| `A` ou `AAAA` sur `votre-domaine.fr` (ou `@`) | Pointe vers la page d'attente ou l'hébergement Hostinger | **Supprimez-le** : le site sera servi par Pages (section 6). |
| `CNAME` ou `A` sur `www` | Idem | **Supprimez-le**. |
| `MX` | Reçoit les e-mails du domaine (par exemple `mx1.hostinger.com`) | **Gardez-le** si vous avez une boîte mail sur ce domaine. |
| `TXT` qui commence par `v=spf1` | Autorise l'envoi d'e-mails (Hostinger, Brevo…) | **Gardez-le.** |
| `TXT` ou `CNAME` contenant `_domainkey`, `_dmarc`, `brevo-code` | Signatures des e-mails (DKIM, DMARC, Brevo) | **Gardez-les.** |

Les enregistrements d'e-mail (`MX`, et les `CNAME` en `_domainkey`) doivent être en **DNS uniquement** (nuage gris), pas en **Proxied** (nuage orange). Cloudflare le fait d'habitude tout seul : vérifiez.

En cas de doute, comparez avec la liste affichée dans Hostinger (**Domaines → votre domaine → DNS / Serveurs de noms**) : tout ce qui concerne les e-mails doit se retrouver chez Cloudflare. Sinon, vos e-mails, et les envois de Prestia par Brevo, s'arrêteraient après la bascule.

5. Cloudflare affiche enfin **deux serveurs de noms**, de la forme `prenom.ns.cloudflare.com`. Gardez cette page ouverte.

### 5.2 Changer les serveurs de noms chez Hostinger

1. hPanel : **Domaines**, puis **Gérer** à côté de `votre-domaine.fr`.
2. Si **DNSSEC** est activé sur le domaine, **désactivez-le d'abord**. Sinon, le domaine deviendrait injoignable pendant la bascule. Vous pourrez le réactiver depuis Cloudflare ensuite (section 5.3).
3. Ouvrez **DNS / Serveurs de noms**, puis **Changer les serveurs de noms**.
4. Choisissez **Modifier les serveurs de noms** (ou « Utiliser des serveurs de noms personnalisés »), effacez ceux d'Hostinger et collez les deux serveurs de Cloudflare.
5. Enregistrez.

Retournez dans Cloudflare et cliquez sur **Vérifier les serveurs de noms**. La bascule prend souvent moins d'une heure, parfois jusqu'à 24 heures. Cloudflare envoie un e-mail quand le domaine est **Actif**.

### 5.3 Une fois le domaine actif

- **SSL/TLS → Présentation** : choisissez **Strict (complet)**.
- **SSL/TLS → Certificats Edge** : activez **Toujours utiliser HTTPS**.
- **DNS → Paramètres** : vous pouvez réactiver **DNSSEC**. Cloudflare affiche alors une valeur à recopier chez Hostinger, dans la rubrique DNSSEC du domaine.

## 6. Brancher le domaine sur le site

### 6.1 Les deux adresses

1. **Workers & Pages → prestia → Domaines personnalisés → Configurer un domaine personnalisé.**
2. Saisissez `votre-domaine.fr`, puis **Activer le domaine**. Cloudflare crée lui-même l'enregistrement DNS.
3. Recommencez avec `www.votre-domaine.fr`.

Chaque domaine passe de **Vérification** à **Actif** en quelques minutes, le temps que le certificat HTTPS soit émis.

Si Cloudflare signale qu'un enregistrement existe déjà, retournez dans **DNS → Enregistrements**, supprimez l'ancien `A` ou `CNAME` de cette adresse (section 5.1), puis recommencez.

### 6.2 Une seule adresse officielle

Pour que `www.votre-domaine.fr` renvoie vers `votre-domaine.fr` (mieux pour Google, et une seule adresse pour les comptes) :

1. Dans le domaine, ouvrez **Règles → Redirect Rules**, puis **Créer une règle**.
2. Partez du modèle **Rediriger de WWW vers la racine** (« Redirect from WWW to root »).
3. Code **301**, avec l'option qui conserve le chemin et les paramètres de l'adresse.
4. Déployez la règle.

Vérifiez : `https://www.votre-domaine.fr/espace/agenda` doit mener à `https://votre-domaine.fr/espace/agenda`.

## 7. Donner la nouvelle adresse aux autres services

Sans ces réglages, la connexion, le paiement et les liens des e-mails renvoient vers `localhost`.

### 7.1 Supabase : les comptes

**Authentication → URL Configuration** :

- **Site URL** : `https://votre-domaine.fr`
- **Redirect URLs**, ajoutez :
  - `https://votre-domaine.fr/**`
  - gardez `http://localhost:5173/**` (ou les adresses `localhost` déjà présentes) pour continuer à travailler sur votre machine ;
  - facultatif, pour les préversions (section 9) : `https://*.prestia.pages.dev/**`

`/**` couvre toutes les pages de retour de l'application, dont `/connexion/retour` (Google, Apple) et `/mot-de-passe-oublie`.

### 7.2 Supabase : les fonctions

Les fonctions de paiement et d'e-mails construisent leurs liens avec `SITE_URL` :

```bash
npx supabase secrets set SITE_URL="https://votre-domaine.fr"
```

Pas besoin de redéployer les fonctions : elles lisent la nouvelle valeur à l'appel suivant.

### 7.3 Google et Apple

- **Google** (Google Auth Platform) : ajoutez `votre-domaine.fr` aux **Domaines autorisés**, et `https://votre-domaine.fr` aux **Origines JavaScript autorisées** du client. Voir `docs/connexion-google.md`, section 2.
- **Apple** : suivez `docs/connexion-apple.md` pour les domaines déclarés.

L'adresse de rappel (`https://<ref>.supabase.co/auth/v1/callback`) ne change pas.

### 7.4 Stripe

- Le webhook pointe vers Supabase : rien à changer.
- **Paramètres → Image de marque et Détails de l'entreprise** : indiquez `https://votre-domaine.fr` comme site web. Stripe l'exige pour activer le mode réel.

### 7.5 Brevo

Si le domaine était déjà authentifié chez Brevo, ses enregistrements (`brevo-code`, DKIM, DMARC) doivent figurer dans le DNS de Cloudflare (section 5.1). Dans Brevo, **Expéditeurs, domaines et IP dédiées → Domaines** : le domaine doit rester **Authentifié**. Sinon, recopiez chez Cloudflare les enregistrements que Brevo affiche.

### 7.6 Vérification finale

Sur `https://votre-domaine.fr` :

- [ ] Connexion avec Google (et Apple si activé) : retour sur Prestia, session ouverte.
- [ ] Mot de passe oublié : le lien de l'e-mail ouvre `votre-domaine.fr`.
- [ ] Paiement en mode test (`docs/paiement-stripe.md`, section 4.1) : retour sur Prestia, formule active.
- [ ] Le code du widget (espace pro → Widget de réservation → Code) contient `votre-domaine.fr`.
- [ ] Une page pro partagée sur WhatsApp ou Instagram affiche son aperçu.

## 8. Mettre à jour le site

Chaque envoi sur la branche `main` (**Valider** puis **Synchroniser** dans VS Code) déclenche un nouveau déploiement. Le site est à jour deux à trois minutes plus tard. Le suivi se trouve dans **Workers & Pages → prestia → Déploiements**.

Si le build échoue, l'ancienne version reste en ligne : rien ne casse pour les visiteurs. Ouvrez le déploiement en échec pour lire l'erreur.

## 9. Préversions, retour en arrière, redéploiement

- **Préversions** : une modification envoyée sur une autre branche que `main` est publiée à part, sur une adresse du type `nom-de-branche.prestia.pages.dev`, sans toucher au site officiel. Attention : elle utilise la **même base Supabase** que le site en ligne, donc les vraies données.
- **Retour en arrière** : **Déploiements**, puis les trois points d'une ancienne version, puis **Revenir à ce déploiement**. C'est instantané.
- **Redéployer sans changer le code** (après avoir modifié une variable) : **Déploiements**, puis les trois points du dernier déploiement de production, puis **Réessayer le déploiement**.

## 10. Ce que ça coûte

- **Cloudflare Pages, offre gratuite** : bande passante illimitée, usage commercial autorisé, 500 builds par mois.
- **Le DNS Cloudflare** : gratuit.
- **Le domaine** : son renouvellement reste facturé par Hostinger.

Vérifiez les conditions à jour sur [cloudflare.com/plans/developer-platform](https://www.cloudflare.com/plans/developer-platform/).

## 11. En cas de problème

| Ce que vous voyez | Cause probable | Que faire |
|---|---|---|
| Le build échoue sur `tsc` ou `error TS…` | Une erreur TypeScript | Lancez `npm run build` sur votre machine, corrigez, renvoyez. |
| Page blanche, et dans la console « Variables d'environnement Supabase manquantes » | Variables `VITE_SUPABASE_*` absentes, ou ajoutées après le build | Section 4.3, puis redéployez (section 9). |
| Erreur 404 en rechargeant une page | Un fichier `404.html` est présent dans `dist/` | Retirez-le de `public/`. |
| Le domaine reste « En attente » dans Cloudflare | Serveurs de noms pas encore pris en compte | Vérifiez la saisie chez Hostinger et patientez (jusqu'à 24 h). |
| Le domaine personnalisé reste en « Vérification » | Un ancien enregistrement `A` ou `CNAME` gêne | Section 6.1. |
| `ERR_TOO_MANY_REDIRECTS` | Mode SSL « Flexible » | Section 5.3 : **Strict (complet)**. |
| Après connexion Google, retour sur `localhost` | Site URL ou Redirect URLs de Supabase | Section 7.1. |
| Après le paiement Stripe, ou dans un lien d'e-mail, retour sur `localhost` | `SITE_URL` absente des secrets Supabase | Section 7.2. |
| Vos e-mails n'arrivent plus depuis la bascule | Enregistrements `MX`, SPF ou DKIM non repris | Section 5.1 : recopiez-les depuis Hostinger ou Brevo. |
| Le widget ne s'affiche pas sur le site d'un pro | En-têtes de `public/_headers` absents ou modifiés | `docs/widget.md`, section 1.4. |
