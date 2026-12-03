# 🔧 Configuration Supabase — Prestia Booking

Ce guide vous explique pas à pas comment connecter l'application Prestia à Supabase (authentification + base de données).

---

## 1. Créer un projet Supabase

1. Allez sur [https://app.supabase.com](https://app.supabase.com)
2. Créez un nouveau projet (ex: `prestia`)
3. Attendez que le projet soit prêt (quelques minutes)

---

## 2. Récupérer les clés API

Dans le tableau de bord Supabase, allez dans **Settings > API** :

- **Project URL** → `https://VOTRE_PROJET.supabase.co`
- **anon public** → clé publique (Anon Key)

---

## 3. Configurer les variables d'environnement

Copiez `.env.example` vers `.env.local` et remplissez :

```bash
cp .env.example .env.local
```

Puis éditez `.env.local` :

```
VITE_SUPABASE_URL=https://votre-projet.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=votre-cle-publishable
```

> ⚠️ Le fichier `.env.local` est dans `.gitignore` et ne sera jamais commit.

---

## 4. Créer la base de données

Dans Supabase, allez dans **SQL Editor** et exécutez le contenu du fichier `supabase-schema.sql` (à la racine du projet).

Ce script crée :

| Table | Usage |
|-------|-------|
| `profiles` | Profils utilisateurs (liés à `auth.users`) |
| `pros` | Professionnels prothésistes ongulaires |
| `prestations` | Services proposés par chaque pro |
| `realisations` | Photos de portfolio |
| `rendez_vous` | Rendez-vous réservés |
| `indisponibilites` | Congés / formations / blocages |
| `options_prestation` | Options (nail art, etc.) |

Et deux fonctions RPC :
- `get_creneaux_libres(pro_id, date, duree_min)` — créeneaux disponibles
- `reserver_creneau(...)` — réservation transactionnelle

---

## 5. Configurer Supabase Auth

Dans **Authentication > Settings** :

- **Site URL** : `http://localhost:5173` (développement) ou votre domaine en production
- **Redirect URLs** : ajoutez :
  - `http://localhost:5173/callback`
  - `http://localhost:5173/`
  - Votre domaine de production + `/callback`

Dans **Authentication > Email Templates**, personnalisez si besoin les e-mails de confirmation.

---

## 6. Configurer Supabase Storage (photos)

Dans **Storage**, créez deux buckets publics :

| Bucket | Usage | Accès public |
|--------|-------|--------------|
| `realisations` | Photos de portfolio des pros | Lecture publique |
| `avatar-pros` | Photos de profil des pros | Lecture publique |

---

## 7. Lancer l'application

```bash
npm install
npm run dev
```

L'application est disponible sur `http://localhost:5173`.

---

## 8. Routes et pages disponibles

| URL | Public | Description |
|-----|--------|-------------|
| `/` | ✅ | Marketplace (recherche pros) |
| `/pros/:slug` | ✅ | Page publique d'une pro |
| `/pros/:slug/reserver` | ✅ | Réservation sans compte |
| `/connexion` | ✅ | Connexion (email + mot de passe) |
| `/inscription` | ✅ | Création de compte |
| `/callback` | ✅ | Callback après confirmation e-mail |
| `/espace/*` | 🔒 | Espace pro (authentifié uniquement) |

---

## 9. Comment utiliser l'authentification dans le code

### Client Supabase (singleton)

```ts
import { supabase } from "@/lib/supabase";
```

### Hook d'auth

```ts
import { useAuth } from "@/hooks/useAuth";

const { user, profile, loading, signIn, signUp, signOut, isAuthenticated } = useAuth();
```

### Exemple : connexion

```tsx
const { signIn } = useAuth();

async function handleLogin(email: string, password: string) {
  const { error } = await signIn(email, password);
  if (error) {
    // afficher l'erreur
    return;
  }
  // rediriger vers /espace
}
```

### Exemple : requête protégée (RLS)

```ts
// Récupérer les rendez-vous de la pro connectée
const { data, error } = await supabase
  .from("rendez_vous")
  .select("*")
  .eq("pro_id", proId);
```

---

## 10. Prochaines étapes (à implémenter)

- [x] Remplacer les données de démonstration par des appels Supabase (`getPros`, `getPro`, `getCreneaux` → RPC, `getAgendaSemaine`)
- [x] Intégrer TanStack Query (`@tanstack/react-query`) pour gérer le cache et le chargement
- [x] Permettre à un compte `pro` de créer son profil et de configurer ses horaires
- [x] Persister les profils, horaires, rendez-vous et indisponibilités dans Supabase
- [ ] Connecter `NailPhoto` aux images stockées dans Supabase Storage
- [ ] Implémenter les écrans pro restants (`clientes`, `prestations`, `horaires`, `portfolio`, `reglages`)
- [ ] Ajouter la réinitialisation de mot de passe (`/mot-de-passe-oublie`)

---

## Dépannage

| Problème | Solution |
|----------|----------|
| `Variables d'environnement Supabase manquantes` | Vérifiez `.env.local` et redémarrez le dev server |
| Erreur CORS | Ajoutez votre URL dans Supabase > API > CORS |
| E-mail de confirmation non reçu | Vérifiez les logs dans Supabase > Auth > Logs |
| RLS bloque les lectures | Vérifiez que les policies sont créées sur chaque table |
