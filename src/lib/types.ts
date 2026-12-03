import type { PromoPrestation } from "./promotions";

/**
 * Types métier du front. Ils préfigurent les tables Supabase :
 * pros, prestations, realisations, rendez_vous, indisponibilites.
 */

export type LieuExercice = "salon" | "domicile";

export type Prestation = {
  id: string;
  nom: string;
  description?: string;
  dureeMin: number;
  /** Prix à payer, en centimes : le prix réduit pendant une promotion. */
  prix: number;
  /** Promotion en cours (prix habituel, motif, remise, fin). */
  promo?: PromoPrestation | null;
};

export type OptionPrestation = {
  id: string;
  nom: string;
  prixLabel: string;
};

export type Realisation = {
  id: string;
  legende: string;
  /** Couleur du placeholder tant qu'il n'y a pas de vraie photo. */
  teinte: string;
  imageUrl?: string;
  aLaUne?: boolean;
  nouveau?: boolean;
};

export type Pro = {
  id: string;
  slug: string;
  nom: string;
  /** Lettre affichée dans l'avatar tant qu'il n'y a pas de photo de profil. */
  initiale: string;
  metier: string;
  /** Zone affichée publiquement (quartier / ville), jamais l'adresse exacte. */
  zone: string;
  ville: string;
  lieu: LieuExercice;
  specialites: string[];
  bio: string;
  horairesLabel: string;
  politiqueAnnulation: string;
  /** Jours ouverts, 0 = dimanche … 6 = samedi. */
  joursOuverts: number[];
  heureOuverture: number;
  heureFermeture: number;
  prochainCreneauLabel: string;
  teinte: string;
  prestations: Prestation[];
  options: OptionPrestation[];
  realisations: Realisation[];
};

export type Creneau = {
  heure: string; // "14:30"
  libre: boolean;
};

export type RendezVous = {
  id: string;
  /** 0 = lundi … 6 = dimanche, dans la semaine affichée. */
  jour: number;
  debut: string; // "09:00"
  fin: string; // "10:30"
  cliente: string;
  prestation: string;
  enLigne?: boolean;
  telephone?: string;
  note?: string;
};

export type Indisponibilite = {
  id: string;
  jour: number;
  debut: string;
  fin: string;
  motif: string;
};
