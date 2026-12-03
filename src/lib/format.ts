/** Formats de la charte : `45 €`, `1 h 30`, `14:30`, dates courtes en français. */

const formateursPrix = new Map<number, Intl.NumberFormat>();
function formateurPrix(decimales: number) {
  let f = formateursPrix.get(decimales);
  if (!f) {
    f = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: decimales,
      maximumFractionDigits: decimales,
    });
    formateursPrix.set(decimales, f);
  }
  return f;
}

/** 5500 → « 55 € » ; 4250 → « 42,50 € ». */
export function formatPrix(centimes: number) {
  return formateurPrix(centimes % 100 === 0 ? 0 : 2).format(centimes / 100);
}

/** Saisie utilisateur (« 42,5 », « 42.50 € ») → centimes, ou null si invalide. */
export function lirePrix(saisie: string): number | null {
  const propre = saisie.replace(/[\s€]/g, "").replace(",", ".");
  if (propre === "" || !/^\d+(\.\d{1,2})?$/.test(propre)) return null;
  return Math.round(Number(propre) * 100);
}

/** Centimes → valeur de champ (« 42,50 », « 55 »). */
export function saisiePrix(centimes: number) {
  return centimes % 100 === 0 ? String(centimes / 100) : (centimes / 100).toFixed(2).replace(".", ",");
}

/** 45 → « 45 min » ; 90 → « 1 h 30 » ; 120 → « 2 h ». */
export function formatDuree(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  return reste ? `${heures} h ${String(reste).padStart(2, "0")}` : `${heures} h`;
}

const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const jourCourtAnnee = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const dateCourte = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const moisAnnee = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const relatif = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });
const jourCourtDate = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const jourLongDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const jourMoisCourtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

/** « jeu. 26 nov. » (l'année n'apparaît que si elle diffère de l'année en cours). */
export function formatJour(iso: string) {
  const date = new Date(iso);
  return (date.getFullYear() === new Date().getFullYear() ? jourCourt : jourCourtAnnee).format(date);
}

/** « 12 nov. 2026 ». */
export const formatDate = (iso: string) => dateCourte.format(new Date(iso));

/** « 14:30 ». */
export const formatHeure = (iso: string) => heure.format(new Date(iso));

/** « novembre 2025 ». */
export const formatMoisAnnee = (iso: string) => moisAnnee.format(new Date(iso));

const JOUR_MS = 86_400_000;

/** « il y a 3 semaines », « dans 2 jours », « aujourd'hui ». */
export function formatRelatif(iso: string, maintenant = Date.now()) {
  const jours = Math.round((Date.parse(iso) - maintenant) / JOUR_MS);
  const abs = Math.abs(jours);
  if (abs < 7) return relatif.format(jours, "day");
  if (abs < 60) return relatif.format(Math.round(jours / 7), "week");
  if (abs < 365) return relatif.format(Math.round(jours / 30), "month");
  return relatif.format(Math.round(jours / 365), "year");
}

/** Pour les recherches : minuscules, sans accents. */
export function normaliser(texte: string) {
  return texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function ajouterJours(date: Date, jours: number) {
  const resultat = new Date(date);
  resultat.setDate(resultat.getDate() + jours);
  return resultat;
}

export function debutDeSemaine(date: Date) {
  const resultat = new Date(date);
  resultat.setHours(0, 0, 0, 0);
  const joursDepuisLundi = (resultat.getDay() + 6) % 7;
  return ajouterJours(resultat, -joursDepuisLundi);
}

export function ajouterMinutes(hhmm: string, minutes: number) {
  const [heures, minutesInitiales] = hhmm.split(":").map(Number);
  const total = heures * 60 + minutesInitiales + minutes;
  const heuresResultat = Math.floor(total / 60) % 24;
  const minutesResultat = total % 60;
  return `${String(heuresResultat).padStart(2, "0")}:${String(minutesResultat).padStart(2, "0")}`;
}

export function formatJourShort(date: Date) {
  return jourCourtDate.format(date).replace(".", "");
}

export const formatJourCourt = formatJourShort;

export function formatJourLong(date: Date) {
  return jourLongDate.format(date);
}

export function formatJourMoisCourt(date: Date) {
  return jourMoisCourtDate.format(date);
}

export function memeJour(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function heureEnMinutes(hhmm: string) {
  const [heures, minutes] = hhmm.split(":").map(Number);
  return heures * 60 + minutes;
}

export function minutesEnHeure(total: number) {
  const heures = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  return `${String(heures).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}
