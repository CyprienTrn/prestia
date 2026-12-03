import { supabase } from "./supabase";
import type { Session, User } from "@supabase/supabase-js";

/**
 * Données du profil utilisateur (table `profiles`).
 */
export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: "cliente" | "pro";
  created_at: string;
};

/**
 * Connexion avec email + mot de passe.
 */
export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  return { data, error };
}

/**
 * Inscription avec email + mot de passe.
 * L'utilisateur reçoit un e-mail de confirmation (selon les réglages Supabase Auth).
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  meta?: { full_name?: string; role?: "cliente" | "pro" },
) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: meta,
    },
  });
  return { data, error };
}

/**
 * Déconnexion.
 */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  return { error };
}

/**
 * Récupère l'utilisateur connecté actuellement (sans attendre un événement auth).
 */
export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  return { user: data?.user ?? null, error };
}

/**
 * Écoute les changements de session (connexion, déconnexion, refresh).
 * Retourne une fonction de désabonnement.
 */
export type AuthStateChange = {
  event: string;
  session: Session | null;
  user: User | null;
};

export function onAuthStateChange(callback: (state: AuthStateChange) => void) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback({ event, session, user: session?.user ?? null });
  });
  return data?.subscription;
}

/**
 * Récupère le profil utilisateur depuis la table `profiles` (si elle existe).
 */
export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error || !data) return null;
  return data as Profile;
}

/**
 * Met à jour le profil utilisateur.
 */
export async function updateProfile(
  userId: string,
  updates: Partial<Profile>,
) {
  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", userId)
    .select()
    .single();

  return { data, error };
}

/**
 * Met à jour le mot de passe de l'utilisateur connecté.
 */
export async function updatePassword(newPassword: string) {
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  return { data, error };
}

/**
 * Demande une réinitialisation de mot de passe (e-mail de réinitialisation envoyé).
 */
export async function requestPasswordReset(email: string) {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/mot-de-passe-oublie`,
  });
  return { data, error };
}

export type { User };