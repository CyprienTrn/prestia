import { supabase } from "@/lib/supabase";

/**
 * E-mails envoyés par Prestia : seulement l'essentiel, jamais de publicité.
 * Les réglages sont rattachés à l'adresse e-mail (clients avec ou sans compte) :
 * depuis le compte (réglages des notifications) ou depuis le lien « Gérer mes e-mails » de chaque e-mail.
 */

export type TypeEmail =
  | "client_confirmation"
  | "client_rappel"
  | "client_changement"
  | "client_message"
  | "pro_reservation"
  | "pro_annulation"
  | "pro_message"
  | "pro_demain"
  /** Réglage du pro : confirmer aux clients les rendez-vous qu'il saisit lui-même. */
  | "client_saisie";

export type ChoixEmails = Partial<Record<TypeEmail | "tous", boolean>>;

type EntreeEmail = { type: TypeEmail; role: "pro" | "client"; titre: string; description: string; defaut: boolean };

/** Mêmes valeurs par défaut que la fonction SQL email_choix_defaut. */
export const CATALOGUE_EMAILS: EntreeEmail[] = [
  {
    type: "pro_reservation",
    role: "pro",
    titre: "Réservations en ligne",
    description: "Quand un client réserve. Plusieurs réservations rapprochées arrivent dans un seul e-mail.",
    defaut: true,
  },
  {
    type: "pro_annulation",
    role: "pro",
    titre: "Annulations et changements",
    description: "Quand un client annule ou déplace son rendez-vous, regroupés eux aussi.",
    defaut: true,
  },
  {
    type: "pro_message",
    role: "pro",
    titre: "Messages restés non lus",
    description: "Seulement s'ils sont encore non lus 30 minutes après, au plus un e-mail par conversation toutes les 12 heures.",
    defaut: true,
  },
  {
    type: "pro_demain",
    role: "pro",
    titre: "Programme du lendemain",
    description: "À 18 h, la liste de vos rendez-vous du lendemain, les jours où vous en avez.",
    defaut: false,
  },
  {
    type: "client_saisie",
    role: "pro",
    titre: "Confirmer aux clients les rendez-vous que je saisis",
    description: "Vos clients reçoivent la confirmation et le rappel des rendez-vous que vous ajoutez vous-même, s'ils ont une adresse e-mail.",
    defaut: true,
  },
  {
    type: "client_confirmation",
    role: "client",
    titre: "Confirmations",
    description: "Juste après chaque réservation, avec le fichier pour votre agenda.",
    defaut: true,
  },
  {
    type: "client_rappel",
    role: "client",
    titre: "Rappels",
    description: "La veille du rendez-vous. Aucun rappel si vous avez réservé moins de 36 heures avant.",
    defaut: true,
  },
  {
    type: "client_changement",
    role: "client",
    titre: "Rendez-vous annulés ou déplacés",
    description: "Quand le professionnel annule ou change l'horaire de votre rendez-vous.",
    defaut: true,
  },
  {
    type: "client_message",
    role: "client",
    titre: "Messages restés non lus",
    description: "Quand un professionnel vous écrit et que vous n'avez pas lu son message 30 minutes après.",
    defaut: true,
  },
];

/** Réglage effectif d'un type (valeur choisie, sinon par défaut ; « tous » coupé : tout est coupé). */
export function emailActif(choix: ChoixEmails, type: TypeEmail) {
  if (choix.tous === false && type !== "client_saisie") return false;
  return choix[type] ?? CATALOGUE_EMAILS.find((e) => e.type === type)?.defaut ?? true;
}

/** Nouveau réglage d'un type ; réactiver un e-mail lève « ne plus rien recevoir ». */
export function avecChoix(choix: ChoixEmails, type: TypeEmail, actif: boolean): ChoixEmails {
  const suivant: ChoixEmails = { ...choix, [type]: actif };
  if (actif && type !== "client_saisie") delete suivant.tous;
  return suivant;
}

/** Tout couper, en une fois. */
export const sansEmail = (choix: ChoixEmails): ChoixEmails => ({ ...choix, tous: false });

/* ================================================================== */
/* Appels                                                              */
/* ================================================================== */

export class ErreurEmails extends Error {}

function erreur(e: { message: string; code?: string }) {
  if (e.message.includes("jeton_inconnu")) return new ErreurEmails("Ce lien n'est plus valable. Utilisez celui du dernier e-mail reçu.");
  if (e.code === "42883" || e.code === "PGRST202" || /emails_/.test(e.message)) {
    return new ErreurEmails("La base n'est pas encore prête : exécutez la migration des e-mails.");
  }
  return new ErreurEmails("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

const lireChoix = (v: unknown): ChoixEmails => {
  const brut = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return Object.fromEntries(Object.entries(brut).filter(([, x]) => typeof x === "boolean")) as ChoixEmails;
};

export async function mesPreferencesEmails(): Promise<{ email: string; choix: ChoixEmails }> {
  const { data, error } = await supabase.rpc("emails_mes_preferences");
  if (error) throw erreur(error);
  const d = (data ?? {}) as { email?: string; choix?: unknown };
  return { email: d.email ?? "", choix: lireChoix(d.choix) };
}

export async function enregistrerMesPreferencesEmails(choix: ChoixEmails) {
  const { error } = await supabase.rpc("emails_regler_mes_preferences", { p_choix: choix });
  if (error) throw erreur(error);
}

export type PreferencesParLien = { email: string; choix: ChoixEmails; pro: boolean };

/** null : lien inconnu. */
export async function preferencesParJeton(jeton: string): Promise<PreferencesParLien | null> {
  if (!/^[0-9a-f-]{36}$/i.test(jeton)) return null;
  const { data, error } = await supabase.rpc("emails_preferences_par_jeton", { p_jeton: jeton });
  if (error) throw erreur(error);
  if (!data) return null;
  const d = data as { email?: string; choix?: unknown; pro?: boolean };
  return { email: d.email ?? "", choix: lireChoix(d.choix), pro: !!d.pro };
}

export async function reglerParJeton(jeton: string, choix: ChoixEmails) {
  const { error } = await supabase.rpc("emails_regler_par_jeton", { p_jeton: jeton, p_choix: choix });
  if (error) throw erreur(error);
}
