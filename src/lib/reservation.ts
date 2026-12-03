/**
 * Calculs du parcours de réservation, sans dépendance à l'interface.
 * Les mêmes règles sont revérifiées par la base au moment de confirmer (fonction reserver_en_ligne).
 */
import { creneauxDuJour, prochainsJours, type ReglesCreneaux } from "@/lib/disponibilites";
import { aujourdhuiIso, dateDepuisIso, decalerJour, jourIso, versHeure } from "@/lib/exceptionsPlanningService";
import type { OptionPublique, PagePublique, PersonneEquipe, PrestationPublique } from "@/lib/pagePubliqueService";

/** Option retenue : quantité 1 pour un forfait, 1 à 10 pour une option par ongle. */
export type ChoixOption = { id: string; quantite: number };
export const QUANTITE_MAX_ONGLES = 10;

export type LigneOption = { option: OptionPublique; quantite: number; prixCentimes: number; dureeMinutes: number };

export type Detail = {
  options: LigneOption[];
  dureeMinutes: number;
  supplementCentimes: number;
  /** Prix à payer : prestation (réduite pendant une promotion) + options. */
  prixCentimes: number;
  /** Prix sans la promotion, ou null s'il n'y en a pas. */
  prixInitialCentimes: number | null;
};

/** Durée et prix de la prestation avec les options choisies (les options inconnues sont ignorées). */
export function detailReservation(prestation: PrestationPublique, choix: ChoixOption[]): Detail {
  const options = choix.flatMap((c) => {
    const option = prestation.options.find((o) => o.id === c.id);
    if (!option) return [];
    const quantite = option.unite === "ongle" ? Math.min(Math.max(Math.round(c.quantite), 1), QUANTITE_MAX_ONGLES) : 1;
    return [{ option, quantite, prixCentimes: option.prixCentimes * quantite, dureeMinutes: option.dureeMinutes * quantite }];
  });
  const supplementCentimes = options.reduce((t, o) => t + o.prixCentimes, 0);
  const dureeMinutes = prestation.dureeMinutes + options.reduce((t, o) => t + o.dureeMinutes, 0);
  return {
    options,
    dureeMinutes,
    supplementCentimes,
    prixCentimes: prestation.prixCentimes + supplementCentimes,
    prixInitialCentimes: prestation.promo ? prestation.promo.prixInitialCentimes + supplementCentimes : null,
  };
}

/** Options dans l'adresse : « nailart:2,depose ». */
export function optionsDepuisTexte(texte: string | null | undefined): ChoixOption[] {
  if (!texte) return [];
  return texte
    .split(",")
    .map((morceau) => morceau.trim())
    .filter(Boolean)
    .slice(0, 10)
    .map((morceau) => {
      const [id, quantite] = morceau.split(":");
      return { id, quantite: Number(quantite) > 0 ? Math.round(Number(quantite)) : 1 };
    });
}

export const optionsVersTexte = (choix: ChoixOption[]) => choix.map((c) => (c.quantite > 1 ? `${c.id}:${c.quantite}` : c.id)).join(",");

/** Garde seulement les options de la prestation, une fois chacune, avec une quantité valide. */
export function nettoyerChoix(prestation: PrestationPublique, choix: ChoixOption[]): ChoixOption[] {
  const vus = new Set<string>();
  return detailReservation(prestation, choix)
    .options.filter((l) => !vus.has(l.option.id) && vus.add(l.option.id))
    .map((l) => ({ id: l.option.id, quantite: l.quantite }));
}

/** Règles de calcul des créneaux (null : horaires ou rendez-vous pris illisibles, pas de réservation en ligne). */
export function reglesPour(page: PagePublique, prestation: PrestationPublique, dureeMinutes: number): ReglesCreneaux | null {
  if (!page.semaine || !page.occupes) return null;
  return {
    semaine: page.semaine,
    exceptions: page.exceptions,
    occupes: page.occupes,
    dureeMinutes,
    pauseMinutes: prestation.pauseMinutes,
    battementMinutes: page.battementMinutes,
    pasMinutes: page.pasCreneauxMinutes,
    delaiMinHeures: page.delaiMinHeures,
    horizonJours: page.horizonJours,
  };
}

/* ================================================================== */
/* Équipe : créneaux par personne                                      */
/* ================================================================== */

/** Personnes réservables pour cette prestation (vide si personne ne la fait en ligne). */
export function personnesPour(page: PagePublique, prestationId: string): PersonneEquipe[] {
  return (page.equipe ?? []).filter((p) => p.toutesPrestations || p.prestations.includes(prestationId));
}

/**
 * Règles d'une personne : ses horaires (ou ceux du salon), les absences du salon et les siennes,
 * ses seuls rendez-vous. Une ouverture exceptionnelle du salon ne vaut que pour qui suit ses horaires.
 * Même ordre que plages_collaborateur côté base.
 */
export function reglesDePersonne(regles: ReglesCreneaux, page: PagePublique, personne: PersonneEquipe): ReglesCreneaux {
  const salon = personne.semaine ? regles.exceptions.filter((e) => e.type !== "ouverture") : regles.exceptions;
  const siennes = (page.exceptionsEquipe ?? []).filter((e) => e.collaborateurId === personne.id);
  return {
    ...regles,
    semaine: personne.semaine ?? regles.semaine,
    exceptions: [...salon, ...siennes],
    occupes: regles.occupes.filter((o) => !o.collaborateurId || o.collaborateurId === personne.id),
  };
}

/**
 * Jours et heures libres sur `nbJours` à partir d'aujourd'hui : ceux de la personne choisie,
 * ou de toute l'équipe réunie (« Peu importe » : la base confie le rendez-vous à la première personne libre).
 * null : disponibilités non calculables.
 */
export function joursPour(
  page: PagePublique,
  prestation: PrestationPublique,
  dureeMinutes: number,
  collaborateurId: string | null = null,
  nbJours?: number,
  maintenant = new Date(),
): Array<{ iso: string; creneaux: number[] }> | null {
  const regles = reglesPour(page, prestation, dureeMinutes);
  if (!regles) return null;
  const n = nbJours ?? regles.horizonJours + 1;
  if (!page.equipe) return prochainsJours(regles, n, maintenant);

  const personnes = personnesPour(page, prestation.id).filter((p) => !collaborateurId || p.id === collaborateurId);
  const parPersonne = personnes.map((p) => prochainsJours(reglesDePersonne(regles, page, p), n, maintenant));
  const aujourdhui = jourIso(maintenant);
  return Array.from({ length: n }, (_, i) => {
    const heures = new Set<number>();
    for (const jours of parPersonne) for (const m of jours[i].creneaux) heures.add(m);
    return { iso: decalerJour(aujourdhui, i), creneaux: [...heures].sort((a, b) => a - b) };
  });
}

/** Jours réservables, d'aujourd'hui jusqu'à l'horizon du professionnel (inclus). */
export function joursReservables(regles: ReglesCreneaux, maintenant = new Date()) {
  const aujourdhui = jourIso(maintenant);
  return Array.from({ length: regles.horizonJours + 1 }, (_, i) => {
    const iso = decalerJour(aujourdhui, i);
    return { iso, creneaux: creneauxDuJour(iso, regles, maintenant) };
  });
}

/** Créneau choisi : jour (AAAA-MM-JJ) et heure de début en minutes depuis minuit, en heure locale. */
export type Creneau = { jour: string; minutes: number };

export const instantDe = (c: Creneau) => {
  const d = dateDepuisIso(c.jour);
  d.setMinutes(c.minutes);
  return d;
};

/** Créneau lu dans l'adresse (?creneau=2026-11-24T08:30:00.000Z), ou null s'il est illisible. */
export function creneauDepuisTexte(texte: string | null | undefined): Creneau | null {
  if (!texte) return null;
  const date = new Date(texte);
  if (Number.isNaN(date.getTime())) return null;
  return { jour: jourIso(date), minutes: date.getHours() * 60 + date.getMinutes() };
}

/** Le créneau est-il toujours libre pour cette durée ? */
export const creneauLibre = (c: Creneau, jours: Array<{ iso: string; creneaux: number[] }>) =>
  !!jours.find((j) => j.iso === c.jour)?.creneaux.includes(c.minutes);

/* ================================================================== */
/* Affichage                                                           */
/* ================================================================== */

const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const moisCourt = new Intl.DateTimeFormat("fr-FR", { month: "short" });

/** « mardi 24 novembre » */
export const libelleJourLong = (iso: string) => jourLong.format(dateDepuisIso(iso));
/** « mar. » */
export const libelleJourCourt = (iso: string) => jourCourt.format(dateDepuisIso(iso));
export const libelleMois = (iso: string) => moisCourt.format(dateDepuisIso(iso));
export const numeroJour = (iso: string) => dateDepuisIso(iso).getDate();

/** « Aujourd'hui », « Demain » ou « Jeudi 26 novembre ». */
export function libelleJourProche(iso: string) {
  const aujourdhui = aujourdhuiIso();
  if (iso === aujourdhui) return "Aujourd'hui";
  if (iso === decalerJour(aujourdhui, 1)) return "Demain";
  return libelleJourLong(iso).replace(/^./, (c) => c.toUpperCase());
}

/** Lien vers le parcours de réservation (route /pros/:slug/reserver), avec le créneau déjà choisi. */
export function lienReservation(slug: string, prestationId: string, debut?: Date) {
  const params = new URLSearchParams({ prestation: prestationId });
  if (debut) params.set("creneau", debut.toISOString());
  return `/pros/${slug}/reserver?${params.toString()}`;
}

/** « mardi 24 novembre à 9:30 » */
export const libelleCreneau = (c: Creneau) => `${libelleJourLong(c.jour)} à ${versHeure(c.minutes).replace(/^0/, "")}`;
export const heure = (minutes: number) => versHeure(minutes).replace(/^0/, "");

/** Moments de la journée, pour ranger les créneaux. */
export function moments(creneaux: number[]) {
  return [
    { titre: "Matin", creneaux: creneaux.filter((m) => m < 12 * 60) },
    { titre: "Après-midi", creneaux: creneaux.filter((m) => m >= 12 * 60 && m < 18 * 60) },
    { titre: "Soir", creneaux: creneaux.filter((m) => m >= 18 * 60) },
  ].filter((g) => g.creneaux.length > 0);
}

/** Conditions d'annulation affichées avant de confirmer. */
export function conditionsAnnulation(page: PagePublique) {
  if (page.politiqueTexte.trim()) return page.politiqueTexte.trim();
  if (page.annulationDelaiHeures <= 0) return "Annulation gratuite jusqu'au début du rendez-vous.";
  return `Annulation gratuite jusqu'à ${page.annulationDelaiHeures} h avant le rendez-vous.`;
}

/** Lieu affichable (jamais l'adresse exacte si le professionnel ne l'a pas rendue publique). */
export function lieu(page: PagePublique) {
  if (page.adresse) return [page.adresse, [page.codePostal, page.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const zone = [page.quartier, page.ville].filter(Boolean).join(", ");
  return page.typeLieu === "domicile" ? `À domicile${zone ? `, ${zone}` : ""}` : zone;
}

/* ================================================================== */
/* Agenda (.ics)                                                       */
/* ================================================================== */

const enUtc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const echapper = (texte: string) => texte.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Fichier d'agenda (RFC 5545) pour ajouter le rendez-vous à son calendrier. */
export function fichierAgenda(r: { id: string; titre: string; debut: Date; fin: Date; lieu: string; description: string }) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Prestia//Reservation//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${r.id}@prestia`,
    `DTSTAMP:${enUtc(new Date())}`,
    `DTSTART:${enUtc(r.debut)}`,
    `DTEND:${enUtc(r.fin)}`,
    `SUMMARY:${echapper(r.titre)}`,
    `LOCATION:${echapper(r.lieu)}`,
    `DESCRIPTION:${echapper(r.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
