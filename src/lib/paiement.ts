import type { OffrePrix, Periode } from "@/lib/abonnement";
import type { Formule } from "@/lib/pageSignature";

/**
 * Paiement de l'abonnement : types et libellés, sans appel réseau.
 * Les montants affichés viennent toujours de la base (apercu_commande) : rien n'est calculé ici qui compte pour le prix.
 */

export type CodeEvalue =
  | { valide: true; code: string; libelle: string; type: "pourcentage" | "montant"; valeur: number; cycles: number; fin: string; remiseCentimes: number }
  | { valide: false; code: string; motif: MotifCode };

export type MotifCode =
  | "inconnu"
  | "pas_encore"
  | "expire"
  | "formule"
  | "periode"
  | "epuise"
  | "deja_utilise"
  | "premiere_souscription"
  | "non_cumulable";

export type Apercu = {
  formule: Formule;
  periode: Periode;
  /** Prix habituel (barré quand une offre est en cours). */
  prixBaseCentimes: number;
  offre: OffrePrix | null;
  /** Prix du moment, avant code promo. */
  prixCentimes: number;
  remiseCentimes: number;
  totalCentimes: number;
  code: CodeEvalue | null;
};

export type StatutCommande = "en_attente" | "payee" | "annulee";

export type Commande = {
  id: string;
  formule: Formule;
  periode: Periode;
  prixBaseCentimes: number;
  offreLibelle: string | null;
  cyclesOffre: number | null;
  prixCentimes: number;
  remiseCentimes: number;
  totalCentimes: number;
  cyclesRemise: number;
  codePromo: string | null;
  statut: StatutCommande;
  fournisseur: "manuel" | "stripe" | "gratuit" | string;
  createdAt: string;
  payeeAt: string | null;
  /** Fin de la formule une fois payée. */
  jusqua: string | null;
};

export const MOTIFS_CODE: Record<MotifCode | "trop_essais", string> = {
  inconnu: "Ce code n'existe pas. Vérifiez son orthographe.",
  pas_encore: "Ce code n'est pas encore valable.",
  expire: "Ce code a expiré.",
  formule: "Ce code ne s'applique pas à cette formule.",
  periode: "Ce code ne s'applique pas à cette facturation.",
  epuise: "Ce code a déjà été utilisé autant de fois que prévu.",
  deja_utilise: "Vous avez déjà profité de ce code.",
  premiere_souscription: "Ce code est réservé à une première souscription.",
  non_cumulable: "Ce code ne s'ajoute pas à l'offre en cours.",
  trop_essais: "Trop d'essais de codes. Réessayez dans une heure.",
};

/** « lancement 2027 » devient « LANCEMENT2027 ». */
export const normaliserCode = (saisie: string) => saisie.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);

/** 4500 → « 45 € », 1450 → « 14,50 € ». */
export function euros(centimes: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: centimes % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(centimes / 100);
}

/** « sur le premier mois », « sur les 3 premiers mois », « sur la première année », « sur les 2 premières années ». */
export function dureeRemise(cycles: number, periode: Periode) {
  if (periode === "annuel") return cycles === 1 ? "sur la première année" : `sur les ${cycles} premières années`;
  return cycles === 1 ? "sur le premier mois" : `sur les ${cycles} premiers mois`;
}

/** « −50 % sur les 3 premiers mois », « −5 € sur le premier mois ». */
export function libelleRemise(code: Extract<CodeEvalue, { valide: true }>, periode: Periode) {
  const montant = code.type === "pourcentage" ? `−${code.valeur} %` : `−${euros(code.valeur)}`;
  return `${montant} ${dureeRemise(code.cycles, periode)}`;
}

/** Montant de chaque paiement, à partir du premier : offre (pendant ses cycles) puis code (pendant les siens). */
export function echeancier(
  a: Pick<Apercu, "prixBaseCentimes" | "prixCentimes" | "offre" | "code">,
  nombre = 40,
): number[] {
  const cyclesOffre = a.offre ? (a.offre.cycles ?? Infinity) : 0;
  const code = a.code?.valide ? a.code : null;
  return Array.from({ length: nombre }, (_, i) => {
    const n = i + 1;
    const prix = n <= cyclesOffre ? a.prixCentimes : a.prixBaseCentimes;
    if (!code || n > code.cycles) return prix;
    const remise = code.type === "pourcentage" ? Math.round((prix * code.valeur) / 100) : code.valeur;
    return Math.max(0, prix - Math.min(prix, remise));
  });
}

const duree = (nombre: number, periode: Periode) =>
  periode === "annuel" ? `${nombre} an${nombre > 1 ? "s" : ""}` : `${nombre} mois`;

/**
 * Ce qui sera réglé après le premier paiement :
 * « Puis 29 € par mois, sans engagement. », « Puis 14,50 € par mois pendant 2 mois, et 29 € ensuite. »,
 * « Puis 9,50 € pendant 1 mois, puis 19 € pendant 1 mois, et 29 € ensuite. »
 */
export function suiteDuPaiement(a: Pick<Apercu, "periode" | "prixBaseCentimes" | "prixCentimes" | "offre" | "code">) {
  const suite = echeancier(a).slice(1);
  // Paliers successifs (montant, nombre de paiements) ; le dernier dure tant que l'abonnement court.
  const paliers: Array<{ montant: number; nombre: number }> = [];
  for (const montant of suite) {
    const dernier = paliers.at(-1);
    if (dernier && dernier.montant === montant) dernier.nombre += 1;
    else paliers.push({ montant, nombre: 1 });
  }
  const unite = a.periode === "annuel" ? "par an" : "par mois";
  if (paliers.length === 1) {
    const montant = paliers[0].montant;
    const remise = montant !== a.prixBaseCentimes || a.prixCentimes !== a.prixBaseCentimes || !!a.code?.valide;
    if (remise) return `Puis ${euros(montant)} ${unite}.`;
    return a.periode === "annuel" ? `Puis ${euros(montant)} par an, renouvelé chaque année.` : `Puis ${euros(montant)} par mois, sans engagement.`;
  }
  const [premier, ...autres] = paliers;
  const milieu = autres.slice(0, -1).map((p) => `, puis ${euros(p.montant)} pendant ${duree(p.nombre, a.periode)}`).join("");
  return `Puis ${euros(premier.montant)} ${unite} pendant ${duree(premier.nombre, a.periode)}${milieu}, et ${euros(autres.at(-1)!.montant)} ensuite.`;
}

/** « Offre de lancement · jusqu'au 31 déc. » est affiché par la page ; ici la durée du prix réduit. */
export function dureeOffre(offre: OffrePrix, periode: Periode) {
  if (offre.cycles === null) return "tant que vous restez abonné";
  if (periode === "annuel") return offre.cycles === 1 ? "la première année" : `les ${offre.cycles} premières années`;
  return offre.cycles === 1 ? "le premier mois" : `les ${offre.cycles} premiers mois`;
}

/**
 * Mode de paiement. « stripe » : la commande ouvre la page de paiement sécurisée de Stripe
 * (fonction « paiement-stripe »). « manuel » : la commande est enregistrée, l'équipe envoie un lien
 * de paiement et active la formule ; c'est aussi ce qui se passe si Stripe n'est pas encore configuré.
 */
export type ModePaiement = "manuel" | "stripe";
export const MODE_PAIEMENT: ModePaiement = "stripe";

export function libelleValidation(totalCentimes: number, mode: ModePaiement = MODE_PAIEMENT) {
  if (mode === "stripe") return totalCentimes === 0 ? "Continuer · 0 € aujourd'hui" : `Payer ${euros(totalCentimes)}`;
  return totalCentimes === 0 ? "Activer ma formule" : `Valider ma commande · ${euros(totalCentimes)}`;
}

/** Libellés de l'abonnement Stripe en cours (page Abonnement). */
export function prochainPrelevement(a: { arretPrevu: boolean; prochainMontant: number | null; echeance: string | null }, formatDate: (iso: string) => string) {
  if (!a.echeance) return null;
  if (a.arretPrevu || a.prochainMontant === null) return `Se termine le ${formatDate(a.echeance)}`;
  return `${euros(a.prochainMontant)} le ${formatDate(a.echeance)}`;
}
