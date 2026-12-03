import type { Formule } from "@/lib/pageSignature";

/* ================================================================== */
/* Tarifs : à ajuster ici, tout l'affichage suit                       */
/* ================================================================== */

export type Periode = "mensuel" | "annuel";

/** Prix en euros. L'année vaut dix mois (deux mois offerts). */
export const TARIFS: Record<Formule, Record<Periode, number>> = {
  essentiel: { mensuel: 19, annuel: 190 },
  signature: { mensuel: 29, annuel: 290 },
};

/* ================================================================== */
/* Prix du moment (offres créées dans la base : prix barré, prix payé) */
/* ================================================================== */

export type OffrePrix = {
  libelle: string;
  /** Fin de l'offre. */
  fin: string;
  /** Paiements au prix de l'offre ; null : tant que l'abonnement est renouvelé. */
  cycles: number | null;
};

export type PrixAffiche = { baseCentimes: number; prixCentimes: number; offre: OffrePrix | null };
export type GrilleTarifs = Record<Formule, Record<Periode, PrixAffiche>>;

const sansOffre = (euros: number): PrixAffiche => ({ baseCentimes: euros * 100, prixCentimes: euros * 100, offre: null });

/** Les prix de base, sans offre (avant chargement, ou base sans la migration des offres). */
export const GRILLE_DE_BASE: GrilleTarifs = {
  essentiel: { mensuel: sansOffre(TARIFS.essentiel.mensuel), annuel: sansOffre(TARIFS.essentiel.annuel) },
  signature: { mensuel: sansOffre(TARIFS.signature.mensuel), annuel: sansOffre(TARIFS.signature.annuel) },
};

/** Offres en cours dans une grille de prix, la plus proche de sa fin d'abord. */
export function offresEnCours(grille: GrilleTarifs) {
  const liste: Array<{ formule: Formule; periode: Periode; prix: PrixAffiche & { offre: OffrePrix } }> = [];
  for (const formule of ["essentiel", "signature"] as Formule[]) {
    for (const periode of ["mensuel", "annuel"] as Periode[]) {
      const p = grille[formule][periode];
      if (p.offre) liste.push({ formule, periode, prix: p as PrixAffiche & { offre: OffrePrix } });
    }
  }
  return liste.sort((a, b) => a.prix.offre.fin.localeCompare(b.prix.offre.fin));
}

/** Jours restants avant la fin d'une offre (0 : se termine aujourd'hui). */
export const joursRestants = (fin: string, maintenant = new Date()) => Math.max(0, Math.ceil((new Date(fin).getTime() - maintenant.getTime()) / 86_400_000) - 1);

/** Mention affichée sous les prix. */
export const MENTION_PRIX = "Prix en euros, sans frais de mise en service.";

export const PERIODES: Array<{ valeur: Periode; libelle: string }> = [
  { valeur: "mensuel", libelle: "Mensuel" },
  { valeur: "annuel", libelle: "Annuel" },
];

/* ================================================================== */
/* Contenu des formules                                                */
/* ================================================================== */

export const ACCROCHES: Record<Formule, string> = {
  essentiel: "Tout pour gérer votre activité et recevoir des réservations.",
  signature: "Une page publique à votre image, pour vous démarquer et convaincre.",
};

type Inclus = boolean | string;
export type LigneComparatif = { libelle: string; detail?: string; essentiel: Inclus; signature: Inclus };

/** Ce que contient chaque formule, par thème : true (inclus), false (non inclus) ou une précision. */
export const GROUPES_FONCTIONNALITES: Array<{ titre: string; lignes: LigneComparatif[] }> = [
  {
    titre: "Gérer votre activité",
    lignes: [
      { libelle: "Agenda et réservation en ligne", detail: "Vos clients réservent jour et nuit, selon vos horaires et vos congés.", essentiel: true, signature: true },
      { libelle: "Confirmations et rappels par e-mail", detail: "Moins d'oublis, sans rien envoyer vous-même.", essentiel: true, signature: true },
      { libelle: "Prestations, options et promotions", essentiel: true, signature: true },
      { libelle: "Fiches clients et historique", essentiel: true, signature: true },
      { libelle: "Messagerie avec vos clients", essentiel: true, signature: true },
      { libelle: "Carte de fidélité", essentiel: true, signature: true },
      { libelle: "Portfolio de vos réalisations", essentiel: true, signature: true },
      { libelle: "Studio : visuels Instagram et TikTok", detail: "Votre carte des prestations et les photos de vos poses, prêtes à publier.", essentiel: true, signature: true },
    ],
  },
  {
    titre: "Votre page publique",
    lignes: [
      { libelle: "Page publique sur la marketplace", essentiel: "Mode simple", signature: "Personnalisée" },
      { libelle: "Ordre, choix et fond de chaque section", detail: "Déplacez, masquez, renommez chaque bloc.", essentiel: false, signature: true },
      { libelle: "Neuf modèles d'en-tête et leurs réglages", essentiel: false, signature: true },
      { libelle: "Ambiances, couleurs, polices et formes", essentiel: false, signature: true },
      { libelle: "Galerie, chiffres clés, appel à réserver, FAQ…", essentiel: false, signature: true },
      { libelle: "Grille de réservation à votre style", detail: "Emplacement, forme des créneaux, couleurs, effets.", essentiel: false, signature: true },
      { libelle: "Bandeau d'annonce", essentiel: false, signature: true },
      { libelle: "Aperçu ordinateur et téléphone", essentiel: "Essai", signature: true },
    ],
  },
  {
    titre: "Sur votre propre site",
    lignes: [
      { libelle: "Widget de réservation", detail: "Dans la page, en bouton ou en bouton flottant, avec vos prestations et vos créneaux.", essentiel: true, signature: true },
      { libelle: "Widget à votre style", detail: "Modèles, fonds clairs ou sombres, polices, formes, sans mention Prestia.", essentiel: "Couleur", signature: true },
    ],
  },
];

/** Toutes les lignes du comparatif, à plat. */
export const COMPARATIF: Array<{ libelle: string; essentiel: Inclus; signature: Inclus }> = GROUPES_FONCTIONNALITES.flatMap((g) =>
  g.lignes.map((l) => ({ libelle: l.libelle, essentiel: l.essentiel, signature: l.signature })),
);

export const QUESTIONS_ABONNEMENT = [
  {
    question: "Comment se passe le paiement ?",
    reponse:
      "Par carte bancaire, sur la page de paiement sécurisée de Stripe : Prestia ne voit jamais le numéro de votre carte. Votre formule est active dès le paiement, puis l'abonnement est prélevé automatiquement chaque mois ou chaque année, aux montants annoncés lors de la commande.",
  },
  {
    question: "Comment arrêter mon abonnement ?",
    reponse:
      "Dans « Gérer mon abonnement », en haut de cette page. L'arrêt prend effet à la fin de la période déjà payée : votre formule reste active jusque-là, et rien n'est plus prélevé ensuite.",
  },
  {
    question: "Où trouver mes factures ?",
    reponse: "Dans « Gérer mon abonnement » : toutes vos factures y sont téléchargeables. Un reçu vous est aussi envoyé par e-mail après chaque paiement.",
  },
  {
    question: "Puis-je essayer Signature avant de m'abonner ?",
    reponse:
      "Oui. Dans « Personnaliser ma page », tout se règle dès maintenant et l'aperçu montre le résultat. Seule la mise en ligne demande la formule Signature.",
  },
  {
    question: "Et si je reviens à Essentiel ?",
    reponse:
      "Votre page publique repasse en mode simple. Vos réglages Signature sont gardés : ils reviennent tels quels si vous vous réabonnez.",
  },
] as const;

/* ================================================================== */
/* Affichage                                                           */
/* ================================================================== */

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** « 29 € », « 24,17 € ». */
export function prix(montant: number) {
  // Arrondi au centime, sans « ,00 » pour les montants ronds.
  const arrondi = Math.round(montant * 100) / 100;
  return euros.format(arrondi).replace(/ | /g, " ");
}

/** Prix mensuel équivalent d'une formule payée à l'année. */
export const parMois = (formule: Formule) => TARIFS[formule].annuel / 12;

/** Économie de l'année par rapport à douze mensualités. */
export const economieAnnuelle = (formule: Formule) => TARIFS[formule].mensuel * 12 - TARIFS[formule].annuel;

export const libellePeriode = (periode: Periode) => (periode === "annuel" ? "à l'année" : "au mois");
