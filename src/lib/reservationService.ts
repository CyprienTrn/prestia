import { supabase } from "@/lib/supabase";
import { getPagePublique, type PagePublique } from "@/lib/pagePubliqueService";
import { promotionsPubliques } from "@/lib/promotionsService";
import type { ChoixOption } from "@/lib/reservation";

/** Clé du cache des données de réservation d'un professionnel. */
export const cleReservation = (slug: string) => ["reservation", slug.toLowerCase()] as const;

/**
 * Tout ce qu'il faut pour réserver : la page publique (prestations, horaires, congés, créneaux pris),
 * avec les prix réduits des promotions en cours. null : professionnel introuvable.
 */
export async function chargerReservation(slug: string): Promise<PagePublique | null> {
  const page = await getPagePublique(slug);
  if (!page) return null;
  const promos = await promotionsPubliques([page.proId]);
  if (promos.size === 0) return page;
  return {
    ...page,
    prestations: page.prestations.map((p) => {
      const promo = promos.get(p.id);
      return promo ? { ...p, prixCentimes: promo.prixCentimes, promo } : p;
    }),
  };
}

export type DemandeReservation = {
  slug: string;
  prestationId: string;
  debut: Date;
  options: ChoixOption[];
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  note: string;
  /** Personne choisie ; absent ou null : « Peu importe », la première personne libre. */
  collaborateurId?: string | null;
};

export type RendezVousConfirme = {
  id: string;
  debut: string;
  fin: string;
  prestation: string;
  prixCentimes: number;
  prixInitialCentimes: number | null;
  promotionMotif: string | null;
  /** Personne qui recevra le client (équipe) ; null : salon sans équipe. */
  collaborateur: { id: string; prenom: string } | null;
};

export type CodeErreur =
  | "creneau_indisponible"
  | "hors_horaires"
  | "delai_depasse"
  | "trop_loin"
  | "coordonnees_invalides"
  | "prestation_introuvable"
  | "option_inconnue"
  | "pro_introuvable"
  | "limite_atteinte"
  | "widget_inactif"
  | "collaborateur_introuvable"
  | "inconnue";

const MESSAGES: Record<CodeErreur, string> = {
  creneau_indisponible: "Ce créneau vient d'être pris. Choisissez-en un autre.",
  hors_horaires: "Ce créneau n'est plus proposé. Choisissez-en un autre.",
  delai_depasse: "Ce créneau est trop proche pour être réservé en ligne. Choisissez-en un autre.",
  trop_loin: "Ce créneau est trop éloigné pour être réservé en ligne. Choisissez-en un autre.",
  coordonnees_invalides: "Vérifiez vos coordonnées.",
  prestation_introuvable: "Cette prestation n'est plus proposée en ligne.",
  option_inconnue: "Une option choisie n'est plus proposée. Vérifiez votre sélection.",
  pro_introuvable: "Ce professionnel n'est plus réservable en ligne.",
  limite_atteinte: "Vous avez déjà plusieurs rendez-vous à venir chez ce professionnel. Contactez-le pour en prendre d'autres.",
  widget_inactif: "La réservation en ligne est momentanément fermée sur ce site.",
  collaborateur_introuvable: "Cette personne ne prend plus cette prestation en ligne. Choisissez quelqu'un d'autre ou « Peu importe ».",
  inconnue: "La réservation n'a pas pu aboutir. Réessayez dans un instant.",
};

/** Erreur de réservation, avec un code pour savoir à quelle étape revenir. */
export class ErreurReservation extends Error {
  readonly code: CodeErreur;
  constructor(code: CodeErreur) {
    super(MESSAGES[code]);
    this.code = code;
    this.name = "ErreurReservation";
  }
  /** Le créneau est en cause : il faut en choisir un autre. */
  get creneauEnCause() {
    return ["creneau_indisponible", "hors_horaires", "delai_depasse", "trop_loin"].includes(this.code);
  }
}

/** Paramètres communs aux deux fonctions de réservation (page publique et widget). */
export const parametresReservation = (d: DemandeReservation) => ({
  p_prestation_id: d.prestationId,
  p_debut: d.debut.toISOString(),
  p_prenom: d.prenom.trim(),
  p_nom: d.nom.trim(),
  p_email: d.email.trim(),
  p_telephone: d.telephone.trim(),
  p_note: d.note.trim(),
  p_options: d.options,
  // Seulement si une personne est choisie : les bases sans équipe gardent leur fonction d'origine.
  ...(d.collaborateurId ? { p_collaborateur_id: d.collaborateurId } : {}),
});

/** Erreur de la base traduite (code reconnu dans le message). */
export function erreurReservation(error: { message?: string }) {
  const code = (Object.keys(MESSAGES) as CodeErreur[]).find((c) => error.message?.includes(c)) ?? "inconnue";
  return new ErreurReservation(code);
}

/** Réserve : la base revérifie le créneau et calcule le prix. */
export async function reserver(d: DemandeReservation): Promise<RendezVousConfirme> {
  const { data, error } = await supabase.rpc("reserver_en_ligne", { p_slug: d.slug, ...parametresReservation(d) });
  if (error) throw erreurReservation(error);
  return rendezVousConfirme(data);
}

/** Réponse de la base lue en rendez-vous confirmé. */
export function rendezVousConfirme(data: unknown): RendezVousConfirme {
  const r = (data ?? {}) as Record<string, unknown>;
  return {
    id: String(r.id),
    debut: String(r.debut),
    fin: String(r.fin),
    prestation: String(r.prestation ?? ""),
    prixCentimes: Number(r.prix_centimes),
    prixInitialCentimes: r.prix_initial_centimes == null ? null : Number(r.prix_initial_centimes),
    promotionMotif: typeof r.promotion_motif === "string" ? r.promotion_motif : null,
    collaborateur: (() => {
      const c = r.collaborateur as Record<string, unknown> | null | undefined;
      return c && typeof c.id === "string" ? { id: c.id, prenom: String(c.prenom ?? "") } : null;
    })(),
  };
}
