/**
 * Promotions : réductions temporaires sur les prestations.
 * Les mêmes règles sont appliquées par la base (migration 20261128090000_promotions.sql) :
 * ce module sert à l'affichage et à la saisie, le prix payé est toujours calculé côté base.
 */

export type TypeRemise = "pourcentage" | "montant";
export type StatutPromotion = "programmee" | "en-cours" | "terminee" | "arretee";

export type Promotion = {
  id: string;
  motif: string;
  type: TypeRemise;
  /** Pourcentage entier (1 à 90) ou montant retiré en centimes. */
  valeur: number;
  toutesPrestations: boolean;
  prestations: string[];
  /** Instants ISO. fin null : jusqu'à l'arrêt manuel. */
  debut: string;
  fin: string | null;
  arreteeLe: string | null;
  creeeLe: string;
};

/** Prix réduit d'une prestation, tel que l'affiche la page publique. */
export type PromoPrestation = {
  prixInitialCentimes: number;
  prixCentimes: number;
  motif: string;
  type: TypeRemise;
  valeur: number;
  fin: string | null;
};

export const MOTIFS_SUGGERES = ["Noël", "Offre de lancement", "Black Friday", "Saint-Valentin", "Fête des mères", "Rentrée", "Anniversaire de l'atelier"];
export const LIMITES_PROMO = { motif: 40, pourcentageMax: 90 } as const;

/* ================================================================== */
/* Calcul                                                              */
/* ================================================================== */

/** Remise en centimes (même calcul que la fonction promotion_remise de la base). */
export function remise(prixCentimes: number, type: TypeRemise, valeur: number) {
  const prix = Math.max(prixCentimes, 0);
  return Math.min(prix, type === "pourcentage" ? Math.round((prix * valeur) / 100) : valeur);
}

export function statutPromotion(p: Pick<Promotion, "debut" | "fin" | "arreteeLe">, maintenant = new Date()): StatutPromotion {
  const t = maintenant.getTime();
  if (p.arreteeLe && new Date(p.arreteeLe).getTime() <= t) return "arretee";
  if (p.fin && new Date(p.fin).getTime() <= t) return "terminee";
  if (new Date(p.debut).getTime() > t) return "programmee";
  return "en-cours";
}

export const estModifiable = (p: Promotion, maintenant = new Date()) => {
  const statut = statutPromotion(p, maintenant);
  return statut === "programmee" || statut === "en-cours";
};

/** Meilleure promotion en cours pour une prestation (la plus forte remise, sans cumul). */
export function meilleurePromotion(prestation: { id: string; prixCentimes: number }, promotions: Promotion[], maintenant = new Date()) {
  let meilleure: { promotion: Promotion; remise: number } | null = null;
  for (const p of promotions) {
    if (statutPromotion(p, maintenant) !== "en-cours") continue;
    if (!p.toutesPrestations && !p.prestations.includes(prestation.id)) continue;
    const r = remise(prestation.prixCentimes, p.type, p.valeur);
    if (r <= 0) continue;
    const mieux =
      !meilleure ||
      r > meilleure.remise ||
      (r === meilleure.remise && (p.fin ?? "9999") < (meilleure.promotion.fin ?? "9999"));
    if (mieux) meilleure = { promotion: p, remise: r };
  }
  if (!meilleure) return null;
  const { promotion, remise: r } = meilleure;
  return {
    prixInitialCentimes: prestation.prixCentimes,
    prixCentimes: prestation.prixCentimes - r,
    motif: promotion.motif,
    type: promotion.type,
    valeur: promotion.valeur,
    fin: promotion.fin,
  } satisfies PromoPrestation;
}

/* ================================================================== */
/* Affichage                                                           */
/* ================================================================== */

const euros = (centimes: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: centimes % 100 === 0 ? 0 : 2 })
    .format(centimes / 100)
    .replace(/ | /g, " ");

/** « −20 % », « −10 € ». */
export const libelleRemise = (type: TypeRemise, valeur: number) => (type === "pourcentage" ? `−${valeur} %` : `−${euros(valeur)}`);

const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const jourMoisAnnee = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** Dernier jour inclus d'une promotion (la fin est exclusive : minuit du lendemain). */
export const dernierJour = (fin: string) => new Date(new Date(fin).getTime() - 1);

/** « jusqu'au 31 déc. » (ou null sans date de fin). */
export const libelleFin = (fin: string | null) => (fin ? `jusqu'au ${jourMois.format(dernierJour(fin))}` : null);

/** « Noël −20 % · jusqu'au 31 déc. » */
export const libelleBadge = (promo: Pick<PromoPrestation, "motif" | "type" | "valeur" | "fin">) =>
  [`${promo.motif} ${libelleRemise(promo.type, promo.valeur)}`, libelleFin(promo.fin)].filter(Boolean).join(" · ");

export function libellePeriode(p: Pick<Promotion, "debut" | "fin" | "arreteeLe">, maintenant = new Date()) {
  const statut = statutPromotion(p, maintenant);
  const debut = jourMoisAnnee.format(new Date(p.debut));
  const fin = p.fin ? jourMoisAnnee.format(dernierJour(p.fin)) : null;
  switch (statut) {
    case "programmee":
      return fin ? `Du ${debut} au ${fin}` : `À partir du ${debut}, sans date de fin`;
    case "en-cours":
      return fin ? `Jusqu'au ${fin} inclus` : "Sans date de fin, jusqu'à ce que vous l'arrêtiez";
    case "terminee":
      return `Terminée le ${fin}`;
    case "arretee":
      return `Arrêtée le ${jourMoisAnnee.format(new Date(p.arreteeLe!))}`;
  }
}

export const LIBELLES_STATUT: Record<StatutPromotion, string> = {
  programmee: "Programmée",
  "en-cours": "En cours",
  terminee: "Terminée",
  arretee: "Arrêtée",
};

/* ================================================================== */
/* Saisie                                                              */
/* ================================================================== */

/** Dates saisies au jour près (« 2026-12-01 »), en heure locale. */
export type BrouillonPromotion = {
  motif: string;
  type: TypeRemise;
  /** Saisie brute : « 20 » (pourcentage) ou « 7,50 » (euros). */
  valeur: string;
  toutesPrestations: boolean;
  prestations: string[];
  debut: string;
  fin: string;
  sansFin: boolean;
};

const deuxChiffres = (n: number) => String(n).padStart(2, "0");
export const dateSaisie = (d: Date) => `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
const minuitLocal = (saisie: string, decalageJours = 0) => {
  const [a, m, j] = saisie.split("-").map(Number);
  return new Date(a, m - 1, j + decalageJours);
};

export function brouillonVide(maintenant = new Date()): BrouillonPromotion {
  const dans7 = new Date(maintenant);
  dans7.setDate(dans7.getDate() + 6);
  return { motif: "", type: "pourcentage", valeur: "", toutesPrestations: true, prestations: [], debut: dateSaisie(maintenant), fin: dateSaisie(dans7), sansFin: false };
}

export function brouillonDepuis(p: Promotion): BrouillonPromotion {
  return {
    motif: p.motif,
    type: p.type,
    valeur: p.type === "pourcentage" ? String(p.valeur) : (p.valeur / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 }),
    toutesPrestations: p.toutesPrestations,
    prestations: p.prestations,
    debut: dateSaisie(new Date(p.debut)),
    fin: p.fin ? dateSaisie(dernierJour(p.fin)) : dateSaisie(new Date(p.debut)),
    sansFin: p.fin === null,
  };
}

/** Lit la valeur saisie : pourcentage entier, ou montant en centimes. */
export function lireValeur(type: TypeRemise, saisie: string): number | null {
  const texte = saisie.replace(/\s|€|%/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(texte)) return null;
  const nombre = Number(texte);
  if (type === "pourcentage") return Number.isInteger(nombre) ? nombre : null;
  return Math.round(nombre * 100);
}

export type ErreursPromotion = Partial<Record<"motif" | "valeur" | "prestations" | "debut" | "fin", string>>;

/**
 * Vérifie la saisie. `debutDejaPasse` : promotion en cours que l'on modifie (son début n'est plus modifiable).
 */
export function validerPromotion(
  b: BrouillonPromotion,
  prestations: Array<{ id: string; nom: string; prixCentimes: number }>,
  options: { maintenant?: Date; debutDejaPasse?: boolean } = {},
): ErreursPromotion {
  const maintenant = options.maintenant ?? new Date();
  const erreurs: ErreursPromotion = {};
  if (!b.motif.trim()) erreurs.motif = "Indiquez le motif, par exemple Noël.";
  else if (b.motif.trim().length > LIMITES_PROMO.motif) erreurs.motif = `${LIMITES_PROMO.motif} caractères au plus.`;

  const valeur = lireValeur(b.type, b.valeur);
  const cibles = b.toutesPrestations ? prestations : prestations.filter((p) => b.prestations.includes(p.id));
  if (valeur === null || valeur <= 0) {
    erreurs.valeur = b.type === "pourcentage" ? "Indiquez un pourcentage entier, par exemple 20." : "Indiquez un montant, par exemple 5 ou 7,50.";
  } else if (b.type === "pourcentage" && valeur > LIMITES_PROMO.pourcentageMax) {
    erreurs.valeur = `${LIMITES_PROMO.pourcentageMax} % au plus.`;
  } else if (b.type === "montant") {
    const gratuite = cibles.find((p) => valeur >= p.prixCentimes);
    if (gratuite) erreurs.valeur = `Ce montant rendrait « ${gratuite.nom} » gratuite : choisissez un montant plus petit ou retirez-la.`;
  }

  if (!b.toutesPrestations && b.prestations.length === 0) erreurs.prestations = "Choisissez au moins une prestation.";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.debut)) erreurs.debut = "Choisissez la date de début.";
  else if (!options.debutDejaPasse && minuitLocal(b.debut, 1) <= maintenant) erreurs.debut = "La promotion ne peut pas commencer dans le passé.";
  if (!b.sansFin) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fin)) erreurs.fin = "Choisissez la date de fin.";
    else if (!erreurs.debut && b.fin < b.debut) erreurs.fin = "La fin doit venir après le début.";
    else if (minuitLocal(b.fin, 1) <= maintenant) erreurs.fin = "La date de fin est déjà passée.";
  }
  return erreurs;
}

const dateValide = (saisie: string) => /^\d{4}-\d{2}-\d{2}$/.test(saisie) && !Number.isNaN(minuitLocal(saisie).getTime());

/** Fin (exclusive) correspondant au dernier jour saisi, ou null si la saisie est vide ou incomplète. */
export const finDepuisSaisie = (dernierJourSaisi: string) => (dateValide(dernierJourSaisi) ? minuitLocal(dernierJourSaisi, 1).toISOString() : null);

/** Saisie → promotion à enregistrer (après validation). Un début fixé à aujourd'hui démarre tout de suite. */
export function versPromotion(b: BrouillonPromotion, maintenant = new Date(), debutExistant?: string) {
  const debutJour = minuitLocal(b.debut);
  const debut = debutExistant ?? (b.debut === dateSaisie(maintenant) ? maintenant : debutJour).toISOString();
  return {
    motif: b.motif.trim(),
    type: b.type,
    valeur: lireValeur(b.type, b.valeur) ?? 0,
    toutesPrestations: b.toutesPrestations,
    prestations: b.toutesPrestations ? [] : b.prestations,
    debut,
    fin: b.sansFin ? null : minuitLocal(b.fin, 1).toISOString(),
  };
}

export type PromotionSaisie = ReturnType<typeof versPromotion>;
