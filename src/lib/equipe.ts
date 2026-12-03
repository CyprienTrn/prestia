import type { HorairesSemaine } from "@/lib/horairesSemaine";
import type { Formule } from "@/lib/pageSignature";

/**
 * Équipe d'un salon : règles partagées par l'espace du titulaire et l'espace collaborateur.
 * La base fait foi (limite, personnes en service) : ces calculs servent l'affichage.
 */

/** Formule Essentiel : personnes actives, titulaire compris. */
export const LIMITE_ESSENTIEL = 3;

/** Couleurs proposées pour distinguer chaque personne dans les plannings. */
export const COULEURS_EQUIPE = ["#7A2E4D", "#2F7A6B", "#E07A63", "#4A5BA8", "#B4456B", "#A8875A", "#5E6B3A", "#6B4FA0"] as const;

/** Un lien d'invitation est valable 14 jours. */
export const DUREE_INVITATION_JOURS = 14;

export type Collaborateur = {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  couleur: string;
  titulaire: boolean;
  actif: boolean;
  reservable: boolean;
  toutesPrestations: boolean;
  /** Prestations faites, quand ce ne sont pas toutes. */
  prestations: string[];
  /** Ses propres horaires ; null : ceux du salon. */
  horaires: HorairesSemaine | null;
  ordre: number;
  /** Lien d'invitation en cours. */
  invitation: { cle: string; expireLe: string } | null;
  /** Son compte est relié (invitation acceptée). */
  compteRelie: boolean;
  rejointLe: string | null;
  creeLe: string;
};

export type SaisieCollaborateur = Pick<
  Collaborateur,
  "prenom" | "nom" | "email" | "couleur" | "actif" | "reservable" | "toutesPrestations" | "prestations" | "horaires"
>;

export const nomComplet = (c: Pick<Collaborateur, "prenom" | "nom">) => [c.prenom, c.nom].filter(Boolean).join(" ");
export const initiale = (prenom: string) => prenom.trim().charAt(0).toUpperCase() || "?";

/** Limite de la formule (null : sans limite). */
export const limiteEquipe = (formule: Formule) => (formule === "signature" ? null : LIMITE_ESSENTIEL);

/** Ordre de l'équipe, identique à la base : titulaire, puis l'ordre choisi, puis l'ancienneté. */
export function trierEquipe<T extends Pick<Collaborateur, "titulaire" | "ordre" | "creeLe" | "id">>(equipe: T[]): T[] {
  return [...equipe].sort(
    (a, b) => Number(b.titulaire) - Number(a.titulaire) || a.ordre - b.ordre || a.creeLe.localeCompare(b.creeLe) || a.id.localeCompare(b.id),
  );
}

/** Personnes en service : actives et dans la limite de la formule (comme equipe_en_service). */
export function idsEnService(equipe: Collaborateur[], formule: Formule): Set<string> {
  const limite = limiteEquipe(formule);
  const actifs = trierEquipe(equipe.filter((c) => c.actif));
  return new Set((limite === null ? actifs : actifs.slice(0, limite)).map((c) => c.id));
}

/** Peut-on activer une personne de plus ? */
export function placeLibre(equipe: Collaborateur[], formule: Formule) {
  const limite = limiteEquipe(formule);
  return limite === null || equipe.filter((c) => c.actif).length < limite;
}

/** Libellé du compteur : « 2 personnes sur 3 » ou « 5 personnes ». */
export function compteurEquipe(equipe: Collaborateur[], formule: Formule) {
  const actifs = equipe.filter((c) => c.actif).length;
  const limite = limiteEquipe(formule);
  const personnes = `${actifs} personne${actifs > 1 ? "s" : ""}`;
  return limite === null ? `${personnes} actives, sans limite` : `${personnes} sur ${limite}`;
}

export type EtatAcces = "titulaire" | "relie" | "invite" | "expire" | "sans_email" | "a_inviter";

/** Où en est l'accès de la personne à son espace. */
export function etatAcces(c: Collaborateur, maintenant = new Date()): EtatAcces {
  if (c.titulaire) return "titulaire";
  if (c.compteRelie) return "relie";
  if (c.invitation) return new Date(c.invitation.expireLe) > maintenant ? "invite" : "expire";
  return c.email ? "a_inviter" : "sans_email";
}

export const LIBELLES_ACCES: Record<EtatAcces, string> = {
  titulaire: "Titulaire",
  relie: "Compte relié",
  invite: "Invitation envoyée",
  expire: "Invitation expirée",
  sans_email: "Sans accès",
  a_inviter: "À inviter",
};

/** Adresse du lien d'invitation. */
export const lienInvitation = (cle: string, origine = typeof window !== "undefined" ? window.location.origin : "") => `${origine}/rejoindre/${cle}`;

const MESSAGES: Record<string, string> = {
  limite_equipe: `La formule Essentiel compte ${LIMITE_ESSENTIEL} personnes actives au plus, vous compris. Passez à Signature pour agrandir l'équipe.`,
  email_requis: "Ajoutez son adresse e-mail pour l'inviter.",
  deja_rejoint: "Cette personne a déjà relié son compte.",
  collaborateur_introuvable: "Cette personne ne fait plus partie de l'équipe.",
  creneau_indisponible: "Cette personne a déjà un rendez-vous à ce moment-là.",
  rendez_vous_introuvable: "Ce rendez-vous n'existe plus.",
  prestation_introuvable: "Une prestation choisie n'existe plus.",
  invitation_invalide: "Ce lien d'invitation n'est plus valable. Demandez-en un nouveau.",
  email_different: "Ce lien a été envoyé à une autre adresse e-mail. Connectez-vous avec celle-ci.",
  deja_titulaire: "Vous êtes titulaire de ce salon : inutile de le rejoindre.",
  deja_equipe: "Votre compte fait déjà partie d'une équipe.",
  connexion_requise: "Connectez-vous pour rejoindre l'équipe.",
  acces_refuse: "Cet espace est réservé aux membres d'une équipe.",
  acces_suspendu: "Votre accès est suspendu. Rapprochez-vous du titulaire du salon.",
  periode_invalide: "Période trop longue.",
};

/** Message lisible pour une erreur de la base (code reconnu dans le message). */
export function messageEquipe(erreur: unknown, defaut = "L'opération n'a pas abouti. Réessayez dans un instant.") {
  const texte = erreur instanceof Error ? erreur.message : typeof erreur === "object" && erreur ? String((erreur as { message?: unknown }).message ?? "") : String(erreur ?? "");
  const code = Object.keys(MESSAGES).find((c) => texte.includes(c));
  return code ? MESSAGES[code] : defaut;
}

/** Code d'erreur reconnu (pour adapter l'écran), ou null. */
export function codeEquipe(erreur: unknown) {
  const texte = erreur instanceof Error ? erreur.message : String((erreur as { message?: unknown } | null)?.message ?? "");
  return Object.keys(MESSAGES).find((c) => texte.includes(c)) ?? null;
}
