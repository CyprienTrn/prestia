# Aide et contact (support tenu par Gloss)

Ce guide explique comment mettre en place l'espace d'aide de Prestia, puis comment traiter les demandes au quotidien. Tout se fait depuis le tableau de bord Supabase (projet hébergé), sans outil supplémentaire.

## Ce que voient vos utilisateurs

| Où | Pour qui | Ce qu'on y trouve |
|---|---|---|
| `/espace/aide` | professionnels connectés | questions fréquentes des pros, formulaire, « Mes demandes » |
| `/aide` | clients et visiteurs | questions fréquentes (choix Client / Professionnel pour un visiteur), formulaire, adresse e-mail |
| `/aide/demandes/:id` et `/espace/aide/demandes/:id` | personne connectée | l'échange complet, la réponse de l'équipe, « C'est réglé, merci » |

On y accède depuis :
- le menu de Gloss, dans l'espace pro : « Aide et contact » et « Signaler un problème ici » (la page en cours est jointe automatiquement) ;
- la navigation de l'espace : « Aide et contact » ;
- le menu du compte : « Aide et contact » ;
- la page de connexion : « Un souci pour vous connecter ? Gloss vous aide ».

Chaque demande reçoit un numéro (à partir de 1001). La personne reçoit un accusé de réception signé Gloss. Avec un compte, elle suit ensuite sa demande dans l'application.

## 1. Mise en place (une seule fois)

### 1.1 Appliquer la migration

Dans le tableau de bord Supabase, ouvrez **SQL Editor**. Collez le contenu de `supabase/migrations/20261207090000_support.sql`, puis cliquez sur **Run**.

Ou, depuis votre poste :

```bash
npx supabase db push
```

### 1.2 Choisir les adresses

Deux adresses entrent en jeu :

- **`email_public`** : l'adresse affichée dans l'application (« Par e-mail »). C'est aussi l'adresse de réponse des e-mails envoyés aux utilisateurs. Par défaut : `support@prestia.fr`.
- **`email_equipe`** : la boîte qui reçoit chaque nouvelle demande. Vide par défaut, et dans ce cas aucune alerte n'est envoyée.

Une même adresse peut tenir les deux rôles. Il faut seulement qu'elle existe vraiment, avec une boîte que vous consultez (chez votre hébergeur de domaine, ou un alias Gmail).

Dans SQL Editor :

```sql
update support_reglages
set email_public  = 'support@prestia.fr',
    email_equipe  = 'support@prestia.fr',
    delai_reponse = 'sous 2 jours ouvrés';
```

Le délai s'affiche tel quel dans l'application et dans les e-mails (« L'équipe vous répond sous 2 jours ouvrés »). Écrivez-le de façon à ce qu'il suive naturellement « vous répond ».

### 1.3 Les e-mails

Les e-mails du support passent par la file d'e-mails déjà en place, envoyée par Brevo. Il n'y a rien de plus à configurer. Pensez seulement à redéployer la fonction d'envoi, car les modèles ont changé :

```bash
npx supabase functions deploy envoyer-emails --use-api
```

## 2. Au quotidien

### 2.1 Une nouvelle demande arrive

Vous recevez sur `email_equipe` un e-mail « Demande n° 1042 (question) : … ». Il contient le message, le profil de la personne (professionnel, client, sans compte), le thème et, pour un problème, la page et le navigateur.

### 2.2 Répondre

Vous avez deux façons de répondre.

**A. Depuis l'application (conseillé)**, dans SQL Editor :

```sql
select support_repondre_equipe(1042, 'Bonjour Léa,
C''est corrigé de notre côté. Pouvez-vous vérifier ?');
```

- La réponse apparaît dans le fil de la demande, avec l'avatar de Gloss et la mention « L'équipe Prestia ».
- La personne reçoit un e-mail « Réponse à votre demande n° 1042 ».
- Dans « Mes demandes », la demande affiche « Nouvelle réponse ».

Les retours à la ligne sont conservés. Doublez les apostrophes (`C''est`).

Un troisième paramètre change le statut si besoin :

```sql
select support_repondre_equipe(1042, 'Nous regardons, je reviens vers vous demain.', 'en_cours');
select support_repondre_equipe(1042, 'Bonne journée.', 'resolue');
```

**B. Par e-mail**, en répondant directement à l'alerte reçue : la réponse part à la personne. C'est pratique, mais cette réponse n'apparaîtra pas dans l'application. Préférez A pour les personnes qui ont un compte.

### 2.3 Les relances

Quand la personne ajoute une précision dans l'application, la demande repasse « En cours » et vous recevez un e-mail « Nouveau message sur la demande n° 1042 ». Vous répondez de la même façon.

Si elle clique sur « C'est réglé, merci », la demande passe « Résolue ». Si elle écrit de nouveau ensuite, la demande est rouverte.

### 2.4 Requêtes utiles

Demandes à traiter, les plus anciennes d'abord :

```sql
select numero, statut, profil, type, theme, sujet, email, created_at
from demandes_support
where statut in ('nouvelle', 'en_cours')
order by created_at;
```

Le fil complet d'une demande :

```sql
select m.auteur, m.contenu, m.created_at
from support_messages m
join demandes_support d on d.id = m.demande_id
where d.numero = 1042
order by m.created_at;
```

Volume par thème sur 30 jours (pour savoir quelles questions ajouter à l'aide) :

```sql
select theme, type, count(*)
from demandes_support
where created_at > now() - interval '30 days'
group by theme, type
order by count(*) desc;
```

## 3. Protections en place

- **Sans compte**, l'adresse e-mail est obligatoire et vérifiée.
- **Limites** :
  - 5 demandes par heure et par adresse ;
  - 30 demandes par heure pour l'ensemble des visiteurs ;
  - 10 précisions par heure sur une demande.
- **Robots** : un champ invisible piège les robots, et leurs demandes sont refusées.
- **Accusé de réception d'un visiteur** : il ne recopie pas son message, pour éviter qu'on se serve du formulaire pour envoyer des e-mails à des inconnus.
- **Confidentialité** : chacun ne voit que ses propres demandes. Seule la clé de service, ou SQL Editor, peut répondre au nom de l'équipe.

## 4. Modifier les questions fréquentes

Les questions sont dans `src/lib/support.ts` (tableau `QUESTIONS`). Chaque entrée indique :
- `id` : un identifiant unique ;
- `theme` : son thème ;
- `pour` : `["pro"]`, `["client"]` ou les deux ;
- `question` et `reponse` ;
- `mots` (facultatif) : des mots-clés supplémentaires pour la recherche.

Les tests vérifient le ton : vouvoiement, sans point d'exclamation. Lancez `npm test` après une modification.

## 5. Vérifier que tout fonctionne

1. Déconnecté, ouvrez `/aide` et envoyez une question avec votre adresse personnelle. Vous devez recevoir l'accusé de réception, et `email_equipe` doit recevoir l'alerte.
2. Connecté en pro, ouvrez le menu de Gloss puis « Signaler un problème ici ». Envoyez, puis « Suivre ma demande ».
3. Dans SQL Editor, répondez avec `support_repondre_equipe`. Rechargez « Aide et contact » : « Nouvelle réponse » s'affiche, et l'e-mail est arrivé.
4. Si un e-mail n'arrive pas, regardez la table `emails` (colonnes `statut` et `erreur`), comme pour les autres e-mails de Prestia.
