import {
  dateDepuisIso,
  decalerJour,
  horairesDuJour,
  jourIso,
  type ExceptionPlanning,
  type SemaineType,
} from "@/lib/exceptionsPlanningService";

/**
 * Calcul des créneaux libres, partagé par la page publique et (plus tard) le parcours de réservation.
 * Indicatif côté navigateur : la disponibilité doit être revérifiée au moment de confirmer (cahier).
 */
export type ReglesCreneaux = {
  semaine: SemaineType;
  exceptions: ExceptionPlanning[];
  /** Rendez-vous pris ; collaborateurId : la personne qui le fait (équipe). */
  occupes: Array<{ debut: string; fin: string; collaborateurId?: string | null }>;
  dureeMinutes: number;
  pauseMinutes: number;
  battementMinutes: number;
  pasMinutes: number;
  delaiMinHeures: number;
  horizonJours: number;
};

const MINUTE = 60_000;

/** Heures de début libres (en minutes depuis minuit) pour un jour donné (AAAA-MM-JJ). */
export function creneauxDuJour(iso: string, regles: ReglesCreneaux, maintenant = new Date()): number[] {
  const { plages } = horairesDuJour(iso, regles.semaine, regles.exceptions);
  if (plages.length === 0) return [];

  const minuit = dateDepuisIso(iso).getTime();
  const limiteBasse = maintenant.getTime() + regles.delaiMinHeures * 60 * MINUTE;
  const limiteHaute = dateDepuisIso(decalerJour(jourIso(maintenant), regles.horizonJours + 1)).getTime();
  if (minuit >= limiteHaute) return [];

  // Rendez-vous de ce jour, en minutes, prolongés du temps entre deux rendez-vous.
  const finJour = minuit + 24 * 60 * MINUTE;
  const pris = regles.occupes
    .map((o) => ({ debut: Date.parse(o.debut), fin: Date.parse(o.fin) }))
    .filter((o) => o.fin > minuit && o.debut < finJour)
    .map((o) => ({ debut: (o.debut - minuit) / MINUTE, fin: (o.fin - minuit) / MINUTE + regles.battementMinutes }));

  const occupe = regles.dureeMinutes + regles.pauseMinutes;
  const resultat: number[] = [];
  for (const plage of plages) {
    const premier = Math.ceil(plage.debut / regles.pasMinutes) * regles.pasMinutes;
    for (let debut = premier; debut + regles.dureeMinutes <= plage.fin; debut += regles.pasMinutes) {
      if (minuit + debut * MINUTE < limiteBasse) continue;
      const fin = debut + occupe + regles.battementMinutes;
      if (pris.some((p) => debut < p.fin && fin > p.debut)) continue;
      resultat.push(debut);
    }
  }
  return resultat;
}

/** Les `nbJours` prochains jours à partir d'aujourd'hui, avec leurs créneaux libres. */
export function prochainsJours(regles: ReglesCreneaux, nbJours: number, maintenant = new Date()) {
  const aujourdhui = jourIso(maintenant);
  return Array.from({ length: nbJours }, (_, i) => {
    const iso = decalerJour(aujourdhui, i);
    return { iso, creneaux: creneauxDuJour(iso, regles, maintenant) };
  });
}
