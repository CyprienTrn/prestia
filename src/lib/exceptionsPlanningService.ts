import { supabase } from "@/lib/supabase";

/* ================================================================== */
/* Types                                                               */
/* ================================================================== */

export type TypeException = "conges" | "fermeture" | "ouverture";

export type ExceptionPlanning = {
  id: string;
  type: TypeException;
  /** Jours concernés, inclus, au format AAAA-MM-JJ. */
  dateDebut: string;
  dateFin: string;
  /** « HH:MM », ou null pour la journée entière. */
  heureDebut: string | null;
  heureFin: string | null;
  /** Privé : visible uniquement par la pro. */
  motif: string;
  /** Absence ou ouverture d'une seule personne de l'équipe ; absent ou null : tout le salon. */
  collaborateurId?: string | null;
};

export type ExceptionSaisie = Omit<ExceptionPlanning, "id">;

/**
 * Horaires habituels de la pro.
 * `joursOuverts`, `heureOuverture` et `heureFermeture` (heures entières) reprennent les colonnes de la table pros :
 * c'est l'« enveloppe » de la semaine, gardée pour la compatibilité.
 * `plagesParJour` (minutes depuis minuit, index JS : 0 = dimanche) donne le détail réel de chaque jour,
 * pause comprise. Quand il manque pour un jour, l'enveloppe s'applique.
 */
export type SemaineType = {
  joursOuverts: number[];
  heureOuverture: number;
  heureFermeture: number;
  plagesParJour?: Partial<Record<number, Plage[]>>;
};

/* ================================================================== */
/* Accès Supabase                                                      */
/* ================================================================== */

type Ligne = {
  id: string;
  type: TypeException;
  date_debut: string;
  date_fin: string;
  heure_debut: string | null;
  heure_fin: string | null;
  motif: string | null;
};

const COLONNES = "id, type, date_debut, date_fin, heure_debut, heure_fin, motif";
const hhmm = (heure: string | null) => (heure ? heure.slice(0, 5) : null);

function depuisLigne(ligne: Ligne): ExceptionPlanning {
  return {
    id: ligne.id,
    type: ligne.type,
    dateDebut: ligne.date_debut,
    dateFin: ligne.date_fin,
    heureDebut: hhmm(ligne.heure_debut),
    heureFin: hhmm(ligne.heure_fin),
    motif: ligne.motif ?? "",
  };
}

function verifier(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Exceptions du salon (pas celles d'une seule personne de l'équipe) qui se terminent à partir de `depuis` (AAAA-MM-JJ). */
export async function listExceptions(proId: string, depuis: string): Promise<ExceptionPlanning[]> {
  const { data, error } = await supabase
    .from("exceptions_planning")
    .select(COLONNES)
    .eq("pro_id", proId)
    .is("collaborateur_id", null)
    .gte("date_fin", depuis)
    .order("date_debut");
  verifier(error);
  return ((data ?? []) as Ligne[]).map(depuisLigne);
}

export async function enregistrerException(proId: string, saisie: ExceptionSaisie, id?: string): Promise<ExceptionPlanning> {
  const ligne = {
    type: saisie.type,
    date_debut: saisie.dateDebut,
    date_fin: saisie.type === "ouverture" ? saisie.dateDebut : saisie.dateFin,
    heure_debut: saisie.type === "conges" ? null : saisie.heureDebut,
    heure_fin: saisie.type === "conges" ? null : saisie.heureFin,
    motif: saisie.motif.trim(),
  };
  const requete = id
    ? supabase.from("exceptions_planning").update(ligne).eq("id", id)
    : supabase.from("exceptions_planning").insert({ ...ligne, pro_id: proId });
  const { data, error } = await requete.select(COLONNES).single();
  verifier(error);
  return depuisLigne(data as Ligne);
}

export async function supprimerException(id: string) {
  const { error } = await supabase.from("exceptions_planning").delete().eq("id", id);
  verifier(error);
}

/**
 * Rendez-vous non annulés qui chevauchent la période. Renvoie null si le comptage échoue :
 * l'alerte est une aide, elle ne doit jamais bloquer la saisie.
 */
export async function compterRendezVous(proId: string, debutIso: string, finIso: string): Promise<number | null> {
  const { count, error } = await supabase
    .from("rendez_vous")
    .select("id", { count: "exact", head: true })
    .eq("pro_id", proId)
    .neq("statut", "annule")
    .lt("debut", finIso)
    .gt("fin", debutIso);
  return error ? null : (count ?? 0);
}

/* ================================================================== */
/* Dates (jours locaux au format AAAA-MM-JJ)                           */
/* ================================================================== */

const deux = (n: number) => String(n).padStart(2, "0");

export const jourIso = (date: Date) => `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;

export function dateDepuisIso(iso: string, heure = "00:00") {
  const [a, m, j] = iso.split("-").map(Number);
  const [h, mi] = heure.split(":").map(Number);
  return new Date(a, m - 1, j, h, mi);
}

export const aujourdhuiIso = () => jourIso(new Date());

export function decalerJour(iso: string, jours: number) {
  const date = dateDepuisIso(iso);
  date.setDate(date.getDate() + jours);
  return jourIso(date);
}

/** Nombre de jours entre deux dates, bornes incluses. */
export function nbJours(debut: string, fin: string) {
  return Math.round((dateDepuisIso(fin).getTime() - dateDepuisIso(debut).getTime()) / 86_400_000) + 1;
}

export const versMinutes = (heure: string) => {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
};

export const versHeure = (minutes: number) => `${deux(Math.floor(minutes / 60))}:${deux(minutes % 60)}`;

/* ================================================================== */
/* Horaires effectifs d'un jour                                         */
/* À réutiliser dans l'agenda et le calcul des créneaux de réservation. */
/* ================================================================== */

/** Plage d'ouverture en minutes depuis minuit. */
export type Plage = { debut: number; fin: number };

export type EtatJour =
  | "ouvert" // horaires habituels
  | "ferme" // jour habituellement fermé
  | "conges"
  | "fermeture" // fermeture exceptionnelle sur la journée
  | "partiel" // ouvert, avec une partie de la journée fermée
  | "exceptionnel"; // ouverture exceptionnelle ou horaires modifiés

export type HorairesJour = { etat: EtatJour; plages: Plage[]; exceptions: ExceptionPlanning[] };

function soustraire(plages: Plage[], debut: number, fin: number): Plage[] {
  return plages.flatMap((plage) => {
    if (fin <= plage.debut || debut >= plage.fin) return [plage];
    const reste: Plage[] = [];
    if (debut > plage.debut) reste.push({ debut: plage.debut, fin: debut });
    if (fin < plage.fin) reste.push({ debut: fin, fin: plage.fin });
    return reste;
  });
}

/** Plages habituelles d'un jour de la semaine (0 = dimanche), sans tenir compte des exceptions. */
export function plagesHabituelles(semaine: SemaineType, jourSemaine: number): Plage[] {
  if (!semaine.joursOuverts.includes(jourSemaine)) return [];
  const detail = semaine.plagesParJour?.[jourSemaine];
  if (detail && detail.length > 0) return detail.map((p) => ({ ...p }));
  return [{ debut: semaine.heureOuverture * 60, fin: semaine.heureFermeture * 60 }];
}

/**
 * Ordre d'application : horaires habituels → ouverture exceptionnelle (remplace) → congés → fermetures.
 * Une fermeture l'emporte donc toujours sur une ouverture le même jour.
 */
export function horairesDuJour(iso: string, semaine: SemaineType, exceptions: ExceptionPlanning[]): HorairesJour {
  const concernees = exceptions.filter((e) => e.dateDebut <= iso && iso <= e.dateFin);
  const jourSemaine = dateDepuisIso(iso).getDay();

  let plages: Plage[] = plagesHabituelles(semaine, jourSemaine);
  let etat: EtatJour = plages.length > 0 ? "ouvert" : "ferme";

  const ouverture = concernees.filter((e) => e.type === "ouverture" && e.heureDebut && e.heureFin).at(-1);
  if (ouverture) {
    plages = [{ debut: versMinutes(ouverture.heureDebut!), fin: versMinutes(ouverture.heureFin!) }];
    etat = "exceptionnel";
  }

  if (concernees.some((e) => e.type === "conges")) return { etat: "conges", plages: [], exceptions: concernees };

  for (const fermeture of concernees.filter((e) => e.type === "fermeture")) {
    if (!fermeture.heureDebut || !fermeture.heureFin) return { etat: "fermeture", plages: [], exceptions: concernees };
    if (plages.length === 0) continue;
    const avant = plages;
    plages = soustraire(plages, versMinutes(fermeture.heureDebut), versMinutes(fermeture.heureFin));
    if (plages.length === 0) return { etat: "fermeture", plages: [], exceptions: concernees };
    if (JSON.stringify(avant) !== JSON.stringify(plages) && etat === "ouvert") etat = "partiel";
  }

  return { etat, plages, exceptions: concernees };
}
