/**
 * Remplace useAuth() dans les tests : `connecter("pro")`, `connecter("client", { full_name: "Léa Martin" })`
 * ou `deconnecter()`. La forme imite celle du hook du projet (user, profile, loading, isAuthenticated, signOut).
 */

export type RoleFactice = "pro" | "client";

type Profil = {
  full_name: string;
  role: RoleFactice;
  avatar_path: string | null;
  landing_page: string;
};

type Utilisateur = {
  id: string;
  email: string;
  created_at: string;
  user_metadata: { role?: RoleFactice; full_name?: string };
};

export const COMPTES = {
  pro: { id: "a97564a4-27b6-4466-bf98-1c3379656575", email: "cyp@atelier.fr", nom: "Cyp Durand" },
  client: { id: "11111111-1111-4111-8111-111111111111", email: "lea.martin@exemple.fr", nom: "Léa Martin" },
} as const;

type Etat = {
  user: Utilisateur | null;
  profile: Profil | null;
  loading: boolean;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
};

const signOut = async () => {};

export const authFactice: { etat: Etat } = {
  etat: { user: null, profile: null, loading: false, isAuthenticated: false, signOut },
};

export function connecter(role: RoleFactice, profil: Partial<Profil> = {}, utilisateur: Partial<Utilisateur> = {}) {
  const compte = COMPTES[role];
  authFactice.etat = {
    user: {
      id: compte.id,
      email: compte.email,
      created_at: "2026-03-14T10:00:00Z",
      user_metadata: { role, full_name: compte.nom },
      ...utilisateur,
    },
    profile: { full_name: compte.nom, role, avatar_path: null, landing_page: "/espace/agenda", ...profil },
    loading: false,
    isAuthenticated: true,
    signOut,
  };
  return authFactice.etat.user!;
}

export function deconnecter() {
  authFactice.etat = { user: null, profile: null, loading: false, isAuthenticated: false, signOut };
}
