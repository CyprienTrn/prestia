# E-mails de Prestia

Les e-mails transactionnels (rendez-vous, messages) et ceux de Supabase Auth (inscription, mot de passe…) partent par **Brevo**. L'offre gratuite de Brevo couvre 300 e-mails par jour, sans carte bancaire.

## Ce qui est envoyé

| À qui | E-mail | Quand |
|---|---|---|
| Client | Confirmation, avec le fichier d'agenda | Juste après la réservation (aussi pour les rendez-vous saisis par le pro, réglable) |
| Client | Rappel | 24 h avant ; aucun si la réservation date de moins de 36 h |
| Client | Rendez-vous annulé ou déplacé par le pro | Tout de suite (déplacement : 5 min, un seul e-mail si plusieurs changements) |
| Client | Message du pro non lu | 30 min après, au plus 1 par conversation toutes les 12 h |
| Pro | Réservations en ligne | Regroupées sur 5 minutes |
| Pro | Annulations et changements faits par un client | Regroupés sur 5 minutes |
| Pro | Message d'un client non lu | 30 min après, au plus 1 par conversation toutes les 12 h |
| Pro | Programme du lendemain | 18 h la veille, **seulement s'il l'a demandé** |

Chaque e-mail contient un lien « Gérer mes e-mails » (page `/emails?jeton=…`), qui permet de couper un type d'e-mail ou tout couper, même sans compte. Avant chaque envoi, la base revérifie tout : un rendez-vous annulé ou un message lu entre-temps ne déclenche rien.

## Fichiers

| Fichier | Rôle |
|---|---|
| `supabase/migrations/20261201090000_emails.sql` | File d'attente, déclencheurs, préférences, planification toutes les 5 minutes. |
| `supabase/functions/_shared/emails.ts` | Mise en page, modèles, fichier d'agenda, regroupement, envoi Brevo, modèles Supabase Auth. |
| `supabase/functions/envoyer-emails/index.ts` | La fonction appelée toutes les 5 minutes. |
| `supabase/templates/*.html` | Les modèles de Supabase Auth, générés depuis `modelesAuth()`. |

## Mise en route

### 1. Brevo

1. Créez un compte sur brevo.com (offre gratuite).
2. **Expéditeurs, domaines et IP dédiées → Domaines** : ajoutez votre domaine et ajoutez chez votre hébergeur DNS les enregistrements proposés (DKIM, DMARC). Sans cette étape, les e-mails arrivent souvent dans les indésirables.
3. **SMTP et API → Clés API** : créez une clé API (pour la fonction).
4. **SMTP et API → SMTP** : notez le serveur, le port, l'identifiant et créez une clé SMTP (pour Supabase Auth).

### 2. E-mails de Supabase Auth

Le serveur d'e-mails fourni par Supabase n'écrit qu'aux membres de votre équipe Supabase : il faut un SMTP à vous pour la production.

1. **Authentication → Emails → SMTP Settings** : activez le SMTP personnalisé avec les accès SMTP de Brevo. Expéditeur : par exemple `bonjour@votre-domaine.fr`, nom « Prestia ».
2. **Authentication → Emails → Templates** : pour chaque modèle, collez l'objet et le contenu du fichier correspondant.

| Modèle Supabase | Fichier | Objet |
|---|---|---|
| Confirm signup | `confirmation.html` | Confirmez votre adresse e-mail |
| Invite user | `invitation.html` | Vous êtes invité sur Prestia |
| Magic Link | `lien-magique.html` | Votre lien de connexion à Prestia |
| Change Email Address | `changement-email.html` | Confirmez votre nouvelle adresse e-mail |
| Reset Password | `reinitialisation.html` | Réinitialisez votre mot de passe Prestia |
| Reauthentication | `reauthentification.html` | Votre code de confirmation Prestia |

En local, ajoutez dans `supabase/config.toml` :

```toml
[auth.email.template.confirmation]
subject = "Confirmez votre adresse e-mail"
content_path = "./supabase/templates/confirmation.html"

[auth.email.template.invite]
subject = "Vous êtes invité sur Prestia"
content_path = "./supabase/templates/invitation.html"

[auth.email.template.magic_link]
subject = "Votre lien de connexion à Prestia"
content_path = "./supabase/templates/lien-magique.html"

[auth.email.template.email_change]
subject = "Confirmez votre nouvelle adresse e-mail"
content_path = "./supabase/templates/changement-email.html"

[auth.email.template.recovery]
subject = "Réinitialisez votre mot de passe Prestia"
content_path = "./supabase/templates/reinitialisation.html"

[auth.email.template.reauthentication]
subject = "Votre code de confirmation Prestia"
content_path = "./supabase/templates/reauthentification.html"
```

Pour modifier un modèle, changez `modelesAuth()` dans `_shared/emails.ts`, puis régénérez les fichiers. Le test « les fichiers de supabase/templates sont à jour » signale un oubli.

### 3. La fonction d'envoi

```bash
supabase functions deploy envoyer-emails --no-verify-jwt
supabase secrets set \
  EMAILS_SECRET="une-longue-chaine-aleatoire" \
  BREVO_API_KEY="xkeysib-…" \
  EXPEDITEUR_EMAIL="bonjour@votre-domaine.fr" \
  EXPEDITEUR_NOM="Prestia" \
  SITE_URL="https://votre-domaine.fr"
```

`--no-verify-jwt` : la fonction vérifie elle-même `EMAILS_SECRET` et refuse tout autre appel.

### 4. L'envoi toutes les 5 minutes

La migration crée la tâche `prestia-emails` (pg_cron + pg_net). Elle a besoin de l'adresse de la fonction et du secret, rangés dans le coffre (SQL Editor, une seule fois) :

```sql
select vault.create_secret('https://<ref-du-projet>.supabase.co/functions/v1/envoyer-emails', 'emails_url');
select vault.create_secret('une-longue-chaine-aleatoire', 'emails_secret'); -- la même que EMAILS_SECRET
```

Tant que ces deux secrets n'existent pas, la tâche ne fait rien. Pour vérifier : `select * from cron.job_run_details order by start_time desc limit 5;` et `select type, statut, erreur from emails order by created_at desc limit 20;`.

### En développement

Sans clé Brevo, lancez la fonction avec `EMAILS_MODE=journal` : chaque e-mail est écrit dans les journaux, rien ne part.

```bash
echo 'EMAILS_SECRET=dev
EMAILS_MODE=journal
SITE_URL=http://localhost:5173' > supabase/functions/.env
supabase functions serve envoyer-emails --env-file supabase/functions/.env --no-verify-jwt
curl -X POST http://localhost:54321/functions/v1/envoyer-emails -H "Authorization: Bearer dev"
```

En local, les e-mails de Supabase Auth arrivent dans Mailpit (http://localhost:54324).
