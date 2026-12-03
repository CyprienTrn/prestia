import type { UserIdentity } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  CHEMIN_RETOUR,
  FOURNISSEURS,
  ORDRE_FOURNISSEURS,
  estFournisseur,
  memoriserIntention,
  nomSaisi,
  normaliserRole,
  messageErreur,
  oublierIntention,
  type Fournisseur,
  type RoleInscription,
  type RoleSaisi,
} from "@/lib/connexionSociale";

export class ErreurConnexionSociale extends Error {}

export const CLE_FOURNISSEURS = ["fournisseurs-connexion"] as const;
export const CLE_IDENTITES = ["mes-identites"] as const;

const adresseRetour = () => `${window.location.origin}${CHEMIN_RETOUR}`;

/**
 * Fournisseurs activés dans Supabase (Authentication > Providers), lus dans les réglages publics de l'authentification.
 * Un bouton n'apparaît donc que si le fournisseur est prêt : pas de page d'erreur brute de Supabase.
 * Si les réglages sont illisibles, tous les fournisseurs prévus sont proposés.
 */
export async function fournisseursActifs(): Promise<Fournisseur[]> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const cle = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !cle || typeof fetch === "undefined") return ORDRE_FOURNISSEURS;
  try {
    const reponse = await fetch(`${url.replace(/\/$/, "")}/auth/v1/settings`, { headers: { apikey: cle } });
    if (!reponse.ok) return ORDRE_FOURNISSEURS;
    const reglages = (await reponse.json()) as { external?: Record<string, unknown> };
    if (!reglages.external || typeof reglages.external !== "object") return ORDRE_FOURNISSEURS;
    return ORDRE_FOURNISSEURS.filter((f) => reglages.external?.[f] === true);
  } catch {
    return ORDRE_FOURNISSEURS;
  }
}

/** Part chez le fournisseur. Le navigateur quitte l'application : la suite se passe sur la page de retour. */
export async function lancerConnexion(
  fournisseur: Fournisseur,
  { role, suite, nom }: { role?: RoleSaisi; suite?: string | null; nom?: string | null } = {},
) {
  memoriserIntention({
    action: "connexion",
    fournisseur,
    role: normaliserRole(role),
    suite: suite ?? undefined,
    nom: nomSaisi(nom) ?? undefined,
  });
  const { error } = await supabase.auth.signInWithOAuth({
    provider: fournisseur,
    options: { redirectTo: adresseRetour(), queryParams: FOURNISSEURS[fournisseur].parametres },
  });
  if (error) {
    oublierIntention();
    throw new ErreurConnexionSociale(messageErreur({ code: error.code, message: error.message }, fournisseur));
  }
}

/** Relie un compte du fournisseur au compte Prestia connecté (« liaison manuelle » à activer dans Supabase). */
export async function lierFournisseur(fournisseur: Fournisseur) {
  memoriserIntention({ action: "liaison", fournisseur, suite: "/compte" });
  const { error } = await supabase.auth.linkIdentity({
    provider: fournisseur,
    options: { redirectTo: adresseRetour(), queryParams: FOURNISSEURS[fournisseur].parametres },
  });
  if (error) {
    oublierIntention();
    throw new ErreurConnexionSociale(messageErreur({ code: error.code, message: error.message }, fournisseur, "liaison"));
  }
}

/* ------------------------------------------------------------------ */
/* Retour du fournisseur                                               */
/* ------------------------------------------------------------------ */

/** Session ouverte au retour (le client Supabase échange le code PKCE de l'adresse avant de répondre). */
export async function sessionDeRetour() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session;
}

export type Inscription = { role: RoleInscription | null; aChoisir: boolean };

export async function monInscription(): Promise<Inscription> {
  const { data, error } = await supabase.rpc("mon_inscription");
  if (error) {
    // Base pas encore migrée : comportement d'avant, on ne demande rien.
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) return { role: null, aChoisir: false };
    throw new ErreurConnexionSociale("Votre compte n'a pas pu être vérifié. Réessayez dans un instant.");
  }
  const v = (data ?? {}) as { role?: string; a_choisir?: boolean };
  return { role: v.role === "pro" || v.role === "client" ? v.role : null, aChoisir: v.a_choisir === true };
}

export async function choisirMonRole(role: RoleInscription, nom?: string | null): Promise<RoleInscription> {
  const nomPropre = nomSaisi(nom);
  // Le nom n'est envoyé que s'il existe : l'appel reste compatible avec une base sans la migration Apple.
  const { data, error } = await supabase.rpc("choisir_mon_role", nomPropre ? { p_role: role, p_nom: nomPropre } : { p_role: role });
  if (error) {
    if (/nom_invalide/.test(error.message)) throw new ErreurConnexionSociale("Ce nom est trop long : 80 caractères au plus.");
    // Déjà choisi (double clic, autre onglet) : on relit le rôle enregistré plutôt que d'afficher une erreur.
    if (/deja_choisi/.test(error.message)) {
      const actuel = await monInscription();
      return actuel.role ?? role;
    }
    throw new ErreurConnexionSociale("Votre choix n'a pas pu être enregistré. Réessayez dans un instant.");
  }
  const v = (data ?? {}) as { role?: string };
  return v.role === "pro" ? "pro" : v.role === "client" ? "client" : role;
}

/** Relit le jeton : user_metadata.role y apparaît tout de suite après le choix. */
export async function rafraichirSession() {
  try {
    await supabase.auth.refreshSession();
  } catch {
    /* le jeton se renouvellera de lui-même */
  }
}

export async function pageArrivee(userId: string): Promise<string | null> {
  const { data } = await supabase.from("profiles").select("landing_page").eq("id", userId).maybeSingle();
  return (data as { landing_page?: string | null } | null)?.landing_page ?? null;
}

/* ------------------------------------------------------------------ */
/* Moyens de connexion du compte                                       */
/* ------------------------------------------------------------------ */

export type Identite = {
  id: string;
  fournisseur: string;
  email: string | null;
  depuis: string | null;
  brute: UserIdentity;
};

export async function mesIdentites(): Promise<Identite[]> {
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) throw new ErreurConnexionSociale("Vos moyens de connexion n'ont pas pu être chargés.");
  return (data?.identities ?? []).map((i) => ({
    id: i.identity_id ?? i.id,
    fournisseur: i.provider,
    email: typeof i.identity_data?.email === "string" ? i.identity_data.email : null,
    depuis: i.created_at ?? null,
    brute: i,
  }));
}

export async function retirerIdentite(identite: Identite) {
  const { error } = await supabase.auth.unlinkIdentity(identite.brute);
  if (error) {
    const fournisseur = estFournisseur(identite.fournisseur) ? identite.fournisseur : "google";
    const generique = messageErreur({}, fournisseur, "liaison");
    const message = messageErreur({ code: error.code, message: error.message }, fournisseur, "liaison");
    throw new ErreurConnexionSociale(
      message === generique ? `Le compte ${FOURNISSEURS[fournisseur].nom} n'a pas pu être retiré. Réessayez dans un instant.` : message,
    );
  }
}
