import { versHeure, versMinutes, type Plage, type SemaineType } from "@/lib/exceptionsPlanningService";

/* ================================================================== */
/* Modèle                                                              */
/* ================================================================== */

/**
 * Horaires d'un jour de la semaine. `plages` contient une ou deux plages (deux = pause dans la journée),
 * en minutes depuis minuit. Les plages d'un jour fermé sont gardées : on les retrouve en le rouvrant.
 */
export type JourHoraires = { ouvert: boolean; plages: Plage[] };

/** Clés 0 à 6, index JS : 0 = dimanche. */
export type HorairesSemaine = Record<number, JourHoraires>;

/** Ordre d'affichage : la semaine commence le lundi. */
export const JOURS_SEMAINE = [
  { index: 1, label: "Lundi", court: "lun.", initiale: "L" },
  { index: 2, label: "Mardi", court: "mar.", initiale: "M" },
  { index: 3, label: "Mercredi", court: "mer.", initiale: "M" },
  { index: 4, label: "Jeudi", court: "jeu.", initiale: "J" },
  { index: 5, label: "Vendredi", court: "ven.", initiale: "V" },
  { index: 6, label: "Samedi", court: "sam.", initiale: "S" },
  { index: 0, label: "Dimanche", court: "dim.", initiale: "D" },
] as const;

export const nomJour = (index: number) => JOURS_SEMAINE.find((j) => j.index === index)?.label ?? "";

/** Bornes de saisie : de 06:00 à 23:00, au quart d'heure. */
export const PAS_MINUTES = 15;
export const HEURE_MIN = 6 * 60;
export const HEURE_MAX = 23 * 60;
export const HEURES_POSSIBLES = Array.from(
  { length: (HEURE_MAX - HEURE_MIN) / PAS_MINUTES + 1 },
  (_, i) => HEURE_MIN + i * PAS_MINUTES,
);

/** Raccourcis proposés en haut de la page. */
export const RACCOURCIS_JOURS = [
  { libelle: "Du lundi au vendredi", jours: [1, 2, 3, 4, 5] },
  { libelle: "Du mardi au samedi", jours: [2, 3, 4, 5, 6] },
  { libelle: "Du lundi au samedi", jours: [1, 2, 3, 4, 5, 6] },
  { libelle: "Tous les jours", jours: [0, 1, 2, 3, 4, 5, 6] },
] as const;

type Enveloppe = Pick<SemaineType, "joursOuverts" | "heureOuverture" | "heureFermeture">;

/* ================================================================== */
/* Conversions                                                         */
/* ================================================================== */

/** Horaires identiques chaque jour, déduits des anciennes colonnes de la table pros. */
export function depuisEnveloppe({ joursOuverts, heureOuverture, heureFermeture }: Enveloppe): HorairesSemaine {
  const debut = Math.max(0, heureOuverture) * 60;
  const fin = Math.min(24, Math.max(heureFermeture, heureOuverture + 1)) * 60;
  const semaine: HorairesSemaine = {};
  for (let jour = 0; jour < 7; jour++) {
    semaine[jour] = { ouvert: joursOuverts.includes(jour), plages: [{ debut, fin }] };
  }
  return semaine;
}

const estHeure = (v: unknown): v is string => typeof v === "string" && /^\d{2}:\d{2}/.test(v);

/** Plages lues depuis le JSON ({ debut: "09:00", fin: "12:30" }), triées ; null si illisibles. */
function lirePlages(brut: unknown): Plage[] | null {
  if (!Array.isArray(brut)) return null;
  const plages = brut
    .filter((p): p is { debut: string; fin: string } => !!p && estHeure(p.debut) && estHeure(p.fin))
    .map((p) => ({ debut: versMinutes(p.debut.slice(0, 5)), fin: versMinutes(p.fin.slice(0, 5)) }))
    .filter((p) => p.fin > p.debut)
    .sort((a, b) => a.debut - b.debut)
    .slice(0, 2);
  return plages.length > 0 ? plages : null;
}

/**
 * Lecture de la colonne pros.horaires_semaine.
 * Format : { "1": { "ouvert": true, "plages": [{ "debut": "09:00", "fin": "19:00" }] }, … }.
 * Tout jour absent ou illisible reprend l'enveloppe (anciennes colonnes), pour ne jamais casser l'affichage.
 */
export function lireHorairesSemaine(brut: unknown, enveloppe: Enveloppe): HorairesSemaine {
  const parDefaut = depuisEnveloppe(enveloppe);
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return parDefaut;
  const source = brut as Record<string, { ouvert?: unknown; plages?: unknown } | undefined>;
  const semaine: HorairesSemaine = {};
  for (let jour = 0; jour < 7; jour++) {
    const entree = source[String(jour)];
    const plages = lirePlages(entree?.plages);
    semaine[jour] =
      entree && plages ? { ouvert: entree.ouvert === true, plages } : parDefaut[jour];
  }
  return semaine;
}

/** Format enregistré dans pros.horaires_semaine. */
export function versJson(semaine: HorairesSemaine) {
  const json: Record<string, { ouvert: boolean; plages: Array<{ debut: string; fin: string }> }> = {};
  for (let jour = 0; jour < 7; jour++) {
    json[String(jour)] = {
      ouvert: semaine[jour].ouvert,
      plages: semaine[jour].plages.map((p) => ({ debut: versHeure(p.debut), fin: versHeure(p.fin) })),
    };
  }
  return json;
}

/**
 * Anciennes colonnes, recalculées à chaque enregistrement : jours ouverts, première ouverture et dernière fermeture
 * de la semaine (heures entières, arrondies vers l'extérieur). Elles restent utilisables par le code existant.
 */
export function enveloppe(semaine: HorairesSemaine): Enveloppe {
  const ouverts = JOURS_SEMAINE.filter((j) => semaine[j.index].ouvert).map((j) => j.index);
  const plages = ouverts.flatMap((jour) => semaine[jour].plages);
  if (plages.length === 0) return { joursOuverts: [], heureOuverture: 9, heureFermeture: 18 };
  const debut = Math.min(...plages.map((p) => p.debut));
  const fin = Math.max(...plages.map((p) => p.fin));
  return {
    joursOuverts: [...ouverts].sort((a, b) => a - b),
    heureOuverture: Math.floor(debut / 60),
    heureFermeture: Math.min(24, Math.ceil(fin / 60)),
  };
}

/** Semaine prête pour horairesDuJour (agenda, congés, page publique, créneaux). */
export function versSemaineType(semaine: HorairesSemaine): SemaineType {
  const plagesParJour: Partial<Record<number, Plage[]>> = {};
  for (let jour = 0; jour < 7; jour++) {
    if (semaine[jour].ouvert) plagesParJour[jour] = semaine[jour].plages.map((p) => ({ ...p }));
  }
  return { ...enveloppe(semaine), plagesParJour };
}

/** Horaires propres à une personne de l'équipe (JSON de collaborateurs.horaires_semaine), prêts pour horairesDuJour. */
export const semaineDepuisJson = (brut: unknown): SemaineType =>
  versSemaineType(lireHorairesSemaine(brut, { joursOuverts: [], heureOuverture: 9, heureFermeture: 18 }));

/**
 * Pour la page publique : détail des plages à partir du JSON renvoyé par page_publique.
 * Renvoie undefined si la colonne n'existe pas encore, l'enveloppe s'applique alors.
 */
export function plagesParJourDepuisJson(brut: unknown): SemaineType["plagesParJour"] {
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return undefined;
  const source = brut as Record<string, { ouvert?: unknown; plages?: unknown } | undefined>;
  const plagesParJour: Partial<Record<number, Plage[]>> = {};
  for (let jour = 0; jour < 7; jour++) {
    const plages = lirePlages(source[String(jour)]?.plages);
    if (source[String(jour)]?.ouvert === true && plages) plagesParJour[jour] = plages;
  }
  return plagesParJour;
}

/* ================================================================== */
/* Calculs et contrôles                                                */
/* ================================================================== */

export const dureeJour = (jour: JourHoraires) =>
  jour.ouvert ? jour.plages.reduce((total, p) => total + Math.max(0, p.fin - p.debut), 0) : 0;

export const dureeSemaine = (semaine: HorairesSemaine) =>
  JOURS_SEMAINE.reduce((total, j) => total + dureeJour(semaine[j.index]), 0);

export const memesPlages = (a: Plage[], b: Plage[]) =>
  a.length === b.length && a.every((p, i) => p.debut === b[i].debut && p.fin === b[i].fin);

export function memesHoraires(a: HorairesSemaine, b: HorairesSemaine) {
  return JOURS_SEMAINE.every(
    ({ index }) =>
      a[index].ouvert === b[index].ouvert && (!a[index].ouvert || memesPlages(a[index].plages, b[index].plages)),
  );
}

/** Vrai si tous les jours ouverts ont exactement les mêmes plages. */
export function horairesIdentiques(semaine: HorairesSemaine) {
  const ouverts = JOURS_SEMAINE.filter((j) => semaine[j.index].ouvert);
  return ouverts.every((j) => memesPlages(semaine[j.index].plages, semaine[ouverts[0].index].plages));
}

/** Message d'erreur pour un jour, ou null s'il est cohérent. */
export function erreurJour(jour: JourHoraires): string | null {
  if (!jour.ouvert) return null;
  const [premiere, seconde] = jour.plages;
  if (!premiere) return "Indiquez vos horaires.";
  if (premiere.fin <= premiere.debut) return "L'heure de fermeture doit suivre l'heure d'ouverture.";
  if (seconde) {
    if (seconde.fin <= seconde.debut) return "La reprise doit précéder la fermeture.";
    if (seconde.debut <= premiere.fin) return "La reprise doit suivre le début de la pause.";
  }
  return null;
}

/** Ajoute une pause : 12:30 – 13:30 si elle tient dans la journée, sinon une heure au milieu. */
export function ajouterPause(plage: Plage): Plage[] {
  const duree = plage.fin - plage.debut;
  if (duree < 2 * 60) return [plage];
  let debutPause = 12 * 60 + 30;
  if (debutPause - plage.debut < 30 || plage.fin - (debutPause + 60) < 30) {
    debutPause = plage.debut + Math.round((duree - 60) / 2 / PAS_MINUTES) * PAS_MINUTES;
  }
  return [
    { debut: plage.debut, fin: debutPause },
    { debut: debutPause + 60, fin: plage.fin },
  ];
}

export const retirerPause = (plages: Plage[]): Plage[] =>
  plages.length < 2 ? plages : [{ debut: plages[0].debut, fin: plages[plages.length - 1].fin }];

/* ================================================================== */
/* Textes                                                              */
/* ================================================================== */

/** « 9 h », « 9 h 30 » : format court pour les petites étiquettes. */
export function heureCourte(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** « 09:00 – 19:00 » ou « 09:00 – 12:30, 14:00 – 19:00 ». */
export const resumerPlages = (plages: Plage[], separateur = ", ") =>
  plages.map((p) => `${versHeure(p.debut)} – ${versHeure(p.fin)}`).join(separateur);

function enumerer(elements: string[]) {
  if (elements.length <= 1) return elements.join("");
  return `${elements.slice(0, -1).join(", ")} et ${elements[elements.length - 1]}`;
}

/** « du mardi au samedi », « le lundi, le mercredi et le vendredi » — jours consécutifs regroupés. */
export function decrireJours(jours: number[]) {
  const groupes: string[][] = [];
  JOURS_SEMAINE.forEach((jour, position) => {
    if (!jours.includes(jour.index)) return;
    const veilleIncluse = position > 0 && jours.includes(JOURS_SEMAINE[position - 1].index);
    const nom = jour.label.toLowerCase();
    if (veilleIncluse) groupes[groupes.length - 1].push(nom);
    else groupes.push([nom]);
  });
  return enumerer(
    groupes.flatMap((groupe) => (groupe.length >= 3 ? [`du ${groupe[0]} au ${groupe[groupe.length - 1]}`] : groupe.map((j) => `le ${j}`))),
  );
}

/** Phrase de synthèse affichée sous le choix des jours. */
export function resumerSemaine(semaine: HorairesSemaine) {
  const ouverts = JOURS_SEMAINE.filter((j) => semaine[j.index].ouvert).map((j) => j.index);
  if (ouverts.length === 0) return "Aucun jour d'ouverture : vos clientes ne pourront pas réserver.";
  const quand = ouverts.length === 7 ? "tous les jours" : decrireJours(ouverts);
  if (!horairesIdentiques(semaine)) return `Ouvert ${quand}, avec des horaires propres à chaque jour.`;
  const plages = semaine[ouverts[0]].plages;
  const heures =
    plages.length === 2
      ? `de ${versHeure(plages[0].debut)} à ${versHeure(plages[1].fin)}, pause de ${versHeure(plages[0].fin)} à ${versHeure(plages[1].debut)}`
      : `de ${versHeure(plages[0].debut)} à ${versHeure(plages[0].fin)}`;
  return `Ouvert ${quand}, ${heures}.`;
}
