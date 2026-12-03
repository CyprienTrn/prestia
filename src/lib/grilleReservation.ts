/**
 * Grille de réservation de la page publique (formule Signature) : où elle se place,
 * comment les jours et les créneaux s'affichent, ses couleurs et ses effets.
 * Sans réglage (page simple), la grille garde exactement son apparence d'origine : GRILLE_DEFAUT.
 */
import { dateDepuisIso, decalerJour } from "@/lib/exceptionsPlanningService";

/* ================================================================== */
/* Modèle                                                              */
/* ================================================================== */

/** Ordinateur : panneau à côté des prestations, ou section pleine largeur (là où se trouve « Disponibilités »). */
export type EmplacementGrille = "panneau" | "section";
export type CotePanneau = "droite" | "gauche";
/** « auto » : bandeau défilant sur téléphone, semaine en grille dans le panneau. */
export type PresentationJours = "auto" | "bandeau" | "semaine" | "liste";
export type NombreJours = "7" | "14";
export type FormeCreneaux = "contour" | "pilule" | "plein" | "texte";
export type ColonnesCreneaux = "2" | "3" | "4";
export type Regroupement = "moments" | "journee" | "continu";
/** Créneaux affichés par moment de la journée ; « auto » : 6 dans le panneau, 8 dans la section. */
export type NombreCreneaux = "auto" | "4" | "8" | "12" | "tous";
export type CouleurGrille = "principale" | "accent" | "perso";
export type FondGrille = "blanc" | "teinte" | "sombre" | "transparent";
export type SurvolCreneaux = "discret" | "souleve" | "lueur" | "remplissage";
export type ApparitionCreneaux = "aucune" | "fondu" | "cascade";

export type GrilleSignature = {
  emplacement: EmplacementGrille;
  cote: CotePanneau;
  /** Le panneau reste visible pendant le défilement. */
  fixe: boolean;
  jours: PresentationJours;
  nbJours: NombreJours;
  /** Petits points sous chaque jour : plus il y en a, plus il reste de créneaux. */
  remplissage: boolean;
  forme: FormeCreneaux;
  colonnes: ColonnesCreneaux;
  regroupement: Regroupement;
  nombre: NombreCreneaux;
  couleur: CouleurGrille;
  /** Utilisée quand couleur vaut « perso ». */
  couleurPerso: string;
  fond: FondGrille;
  survol: SurvolCreneaux;
  apparition: ApparitionCreneaux;
  /** Le créneau le plus proche est mis en avant. */
  plusTot: boolean;
  /** « Plus que 2 créneaux » sous une journée presque complète. */
  dernieresPlaces: boolean;
  /** Vide : « Prochaines disponibilités ». */
  titre: string;
  /** Vide : « Choisir un créneau ». */
  bouton: string;
  /** Petit mot sous la grille (facultatif). */
  message: string;
  /** Contenu du panneau. */
  recap: boolean;
  annulation: boolean;
  ecrire: boolean;
};

export const LIMITES_GRILLE = { titre: 50, bouton: 30, message: 160 } as const;

export const TITRE_GRILLE_DEFAUT = "Prochaines disponibilités";
export const BOUTON_GRILLE_DEFAUT = "Choisir un créneau";

/** L'apparence d'origine de la page publique : la page simple n'en a jamais d'autre. */
export const GRILLE_DEFAUT: GrilleSignature = {
  emplacement: "panneau",
  cote: "droite",
  fixe: true,
  jours: "auto",
  nbJours: "14",
  remplissage: false,
  forme: "contour",
  colonnes: "3",
  regroupement: "moments",
  nombre: "auto",
  couleur: "principale",
  couleurPerso: "#7A2E4D",
  fond: "blanc",
  survol: "discret",
  apparition: "aucune",
  plusTot: false,
  dernieresPlaces: false,
  titre: "",
  bouton: "",
  message: "",
  recap: true,
  annulation: true,
  ecrire: true,
};

/* ================================================================== */
/* Catalogues (libellés de l'éditeur)                                  */
/* ================================================================== */

type Choix<T extends string> = ReadonlyArray<{ valeur: T; libelle: string; description?: string }>;

export const EMPLACEMENTS: Choix<EmplacementGrille> = [
  { valeur: "panneau", libelle: "Panneau", description: "À côté de vos prestations, toujours à portée de clic." },
  { valeur: "section", libelle: "Section", description: "Pleine largeur, à la place de la section Disponibilités." },
];

export const COTES: Choix<CotePanneau> = [
  { valeur: "droite", libelle: "À droite" },
  { valeur: "gauche", libelle: "À gauche" },
];

export const PRESENTATIONS_JOURS: Choix<PresentationJours> = [
  { valeur: "auto", libelle: "Selon l'écran", description: "Un bandeau sur téléphone, la semaine en grille dans le panneau." },
  { valeur: "bandeau", libelle: "Bandeau", description: "Les jours défilent sur une ligne." },
  { valeur: "semaine", libelle: "Semaine", description: "Sept jours par ligne, comme un calendrier." },
  { valeur: "liste", libelle: "Liste", description: "Chaque jour libre sur une ligne, avec ses premiers créneaux." },
];

export const NOMBRES_JOURS: Choix<NombreJours> = [
  { valeur: "7", libelle: "Une semaine" },
  { valeur: "14", libelle: "Deux semaines" },
];

export const FORMES_CRENEAUX: Choix<FormeCreneaux> = [
  { valeur: "contour", libelle: "Contour" },
  { valeur: "pilule", libelle: "Pilule" },
  { valeur: "plein", libelle: "Plein" },
  { valeur: "texte", libelle: "Épuré" },
];

export const COLONNES: Choix<ColonnesCreneaux> = [
  { valeur: "2", libelle: "2 par ligne" },
  { valeur: "3", libelle: "3 par ligne" },
  { valeur: "4", libelle: "4 par ligne" },
];

export const REGROUPEMENTS: Choix<Regroupement> = [
  { valeur: "moments", libelle: "Matin, après-midi" },
  { valeur: "journee", libelle: "Matin, après-midi, soirée" },
  { valeur: "continu", libelle: "Sans regroupement" },
];

export const NOMBRES_CRENEAUX: Choix<NombreCreneaux> = [
  { valeur: "auto", libelle: "Automatique" },
  { valeur: "4", libelle: "4" },
  { valeur: "8", libelle: "8" },
  { valeur: "12", libelle: "12" },
  { valeur: "tous", libelle: "Tous" },
];

export const COULEURS_GRILLE: Choix<CouleurGrille> = [
  { valeur: "principale", libelle: "Couleur principale" },
  { valeur: "accent", libelle: "Couleur d'accent" },
  { valeur: "perso", libelle: "Sur mesure" },
];

export const FONDS_GRILLE: Choix<FondGrille> = [
  { valeur: "blanc", libelle: "Blanc" },
  { valeur: "teinte", libelle: "Teinté" },
  { valeur: "sombre", libelle: "Sombre" },
  { valeur: "transparent", libelle: "Transparent" },
];

export const SURVOLS: Choix<SurvolCreneaux> = [
  { valeur: "discret", libelle: "Discret", description: "Le contour prend votre couleur." },
  { valeur: "souleve", libelle: "Soulevé", description: "Le créneau se soulève avec une ombre." },
  { valeur: "lueur", libelle: "Lueur", description: "Un halo coloré l'entoure." },
  { valeur: "remplissage", libelle: "Remplissage", description: "Il se remplit de votre couleur." },
];

export const APPARITIONS: Choix<ApparitionCreneaux> = [
  { valeur: "aucune", libelle: "Aucune" },
  { valeur: "fondu", libelle: "Fondu" },
  { valeur: "cascade", libelle: "En cascade" },
];

/* ================================================================== */
/* Modèles prêts                                                       */
/* ================================================================== */

/** Réglages d'apparence que les modèles changent (l'emplacement et les textes sont gardés). */
const CLES_MODELE = [
  "jours",
  "remplissage",
  "forme",
  "colonnes",
  "regroupement",
  "fond",
  "survol",
  "apparition",
  "plusTot",
  "dernieresPlaces",
] as const satisfies ReadonlyArray<keyof GrilleSignature>;

type ReglagesModele = Pick<GrilleSignature, (typeof CLES_MODELE)[number]>;

export type ModeleGrille = { id: string; nom: string; description: string; reglages: ReglagesModele };

const reglagesDe = (g: GrilleSignature): ReglagesModele =>
  Object.fromEntries(CLES_MODELE.map((cle) => [cle, g[cle]])) as ReglagesModele;

export const MODELES_GRILLE: ModeleGrille[] = [
  { id: "classique", nom: "Classique", description: "Sobre et lisible.", reglages: reglagesDe(GRILLE_DEFAUT) },
  {
    id: "douceur",
    nom: "Douceur",
    description: "Pilules teintées, apparition en cascade.",
    reglages: { ...reglagesDe(GRILLE_DEFAUT), forme: "pilule", fond: "teinte", survol: "souleve", apparition: "cascade", remplissage: true },
  },
  {
    id: "agenda",
    nom: "Agenda",
    description: "Un jour par ligne, tout se lit d'un coup d'œil.",
    reglages: { ...reglagesDe(GRILLE_DEFAUT), jours: "liste", forme: "plein", survol: "remplissage", apparition: "fondu", dernieresPlaces: true },
  },
  {
    id: "nuit",
    nom: "Nuit",
    description: "Fond sombre, halo lumineux au survol.",
    reglages: { ...reglagesDe(GRILLE_DEFAUT), fond: "sombre", forme: "pilule", survol: "lueur", apparition: "fondu", plusTot: true, remplissage: true },
  },
  {
    id: "epure",
    nom: "Épuré",
    description: "Sans cadre, quatre créneaux par ligne.",
    reglages: { ...reglagesDe(GRILLE_DEFAUT), fond: "transparent", forme: "texte", colonnes: "4", regroupement: "continu", survol: "remplissage" },
  },
];

export const appliquerModele = (grille: GrilleSignature, modele: ModeleGrille): GrilleSignature => ({ ...grille, ...modele.reglages });

/** Le modèle dont la grille a exactement les réglages d'apparence. */
export const modeleActif = (grille: GrilleSignature) =>
  MODELES_GRILLE.find((m) => CLES_MODELE.every((cle) => m.reglages[cle] === grille[cle]))?.id;

/* ================================================================== */
/* Lecture sûre                                                        */
/* ================================================================== */

type Brut = Record<string, unknown>;
const objet = (v: unknown): Brut => (v && typeof v === "object" && !Array.isArray(v) ? (v as Brut) : {});
const chaine = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const booleen = (v: unknown, defaut: boolean) => (typeof v === "boolean" ? v : defaut);
function parmi<T extends string>(v: unknown, choix: Choix<T>, defaut: T): T {
  return typeof v === "string" && choix.some((c) => c.valeur === v) ? (v as T) : defaut;
}
export const estCouleur = (v: unknown): v is string => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v);

/** Réglages lus dans la configuration enregistrée : toujours complets et valides. */
export function lireGrille(brut: unknown): GrilleSignature {
  const g = objet(brut);
  const d = GRILLE_DEFAUT;
  return {
    emplacement: parmi(g.emplacement, EMPLACEMENTS, d.emplacement),
    cote: parmi(g.cote, COTES, d.cote),
    fixe: booleen(g.fixe, d.fixe),
    jours: parmi(g.jours, PRESENTATIONS_JOURS, d.jours),
    nbJours: parmi(g.nbJours, NOMBRES_JOURS, d.nbJours),
    remplissage: booleen(g.remplissage, d.remplissage),
    forme: parmi(g.forme, FORMES_CRENEAUX, d.forme),
    colonnes: parmi(g.colonnes, COLONNES, d.colonnes),
    regroupement: parmi(g.regroupement, REGROUPEMENTS, d.regroupement),
    nombre: parmi(g.nombre, NOMBRES_CRENEAUX, d.nombre),
    couleur: parmi(g.couleur, COULEURS_GRILLE, d.couleur),
    couleurPerso: estCouleur(g.couleurPerso) ? g.couleurPerso.toUpperCase() : d.couleurPerso,
    fond: parmi(g.fond, FONDS_GRILLE, d.fond),
    survol: parmi(g.survol, SURVOLS, d.survol),
    apparition: parmi(g.apparition, APPARITIONS, d.apparition),
    plusTot: booleen(g.plusTot, d.plusTot),
    dernieresPlaces: booleen(g.dernieresPlaces, d.dernieresPlaces),
    titre: chaine(g.titre, LIMITES_GRILLE.titre),
    bouton: chaine(g.bouton, LIMITES_GRILLE.bouton),
    message: chaine(g.message, LIMITES_GRILLE.message),
    recap: booleen(g.recap, d.recap),
    annulation: booleen(g.annulation, d.annulation),
    ecrire: booleen(g.ecrire, d.ecrire),
  };
}

/* ================================================================== */
/* Affichage                                                           */
/* ================================================================== */

/** Couleur de la grille (jour choisi, survol, créneaux pleins, liens). */
export function couleurGrille(grille: GrilleSignature, couleurs: { principale: string; accent: string }) {
  if (grille.couleur === "accent") return couleurs.accent;
  if (grille.couleur === "perso") return grille.couleurPerso;
  return couleurs.principale;
}

export const titreGrille = (grille: GrilleSignature) => grille.titre.trim() || TITRE_GRILLE_DEFAUT;
export const boutonGrille = (grille: GrilleSignature) => grille.bouton.trim() || BOUTON_GRILLE_DEFAUT;

export type Variante = "panneau" | "section";

/** Présentation des jours effectivement utilisée. */
export function presentationJours(grille: GrilleSignature, variante: Variante): Exclude<PresentationJours, "auto"> {
  if (grille.jours !== "auto") return grille.jours;
  return variante === "panneau" ? "semaine" : "bandeau";
}

/** Nombre de créneaux montrés par moment (Infinity : tous). */
export function limiteCreneaux(grille: GrilleSignature, variante: Variante): number {
  if (grille.nombre === "tous") return Infinity;
  if (grille.nombre === "auto") return variante === "panneau" ? 6 : 8;
  return Number(grille.nombre);
}

const MIDI = 12 * 60;
const SOIR = 18 * 60;

/** Créneaux (minutes depuis minuit) rangés par moment de la journée ; les moments vides sont retirés. */
export function groupesCreneaux(creneaux: number[], regroupement: Regroupement): Array<{ titre: string | null; liste: number[] }> {
  const groupes =
    regroupement === "continu"
      ? [{ titre: null, liste: creneaux }]
      : regroupement === "journee"
        ? [
            { titre: "Matin", liste: creneaux.filter((m) => m < MIDI) },
            { titre: "Après-midi", liste: creneaux.filter((m) => m >= MIDI && m < SOIR) },
            { titre: "Soirée", liste: creneaux.filter((m) => m >= SOIR) },
          ]
        : [
            { titre: "Matin", liste: creneaux.filter((m) => m < MIDI) },
            { titre: "Après-midi", liste: creneaux.filter((m) => m >= MIDI) },
          ];
  return groupes.filter((g) => g.liste.length > 0);
}

/** Niveau de remplissage d'un jour, de 0 (complet ou fermé) à 3 (beaucoup de créneaux). */
export const niveauJour = (nbCreneaux: number) => (nbCreneaux <= 0 ? 0 : nbCreneaux <= 3 ? 1 : nbCreneaux <= 7 ? 2 : 3);

/** Sous ce nombre de créneaux, une journée est signalée presque complète. */
export const SEUIL_DERNIERES_PLACES = 3;
export const presqueComplet = (nbCreneaux: number) => nbCreneaux > 0 && nbCreneaux <= SEUIL_DERNIERES_PLACES;

/** Le créneau le plus proche : premier créneau du premier jour libre. */
export function premierCreneau(jours: Array<{ iso: string; creneaux: number[] }>) {
  const jour = jours.find((j) => j.creneaux.length > 0);
  return jour ? { iso: jour.iso, minutes: Math.min(...jour.creneaux) } : null;
}

/* ================================================================== */
/* Exemple pour l'aperçu de l'éditeur                                  */
/* ================================================================== */

const EXEMPLES = [
  [570, 630, 840, 930, 990],
  [540, 570, 600, 660, 690, 840, 870, 900, 960, 1020, 1080, 1110],
  [600, 1050],
  [540, 600, 660, 870, 930, 990, 1110],
];

/**
 * Deux semaines de créneaux fictifs, à partir d'aujourd'hui (fermé le dimanche et le lundi),
 * avec des journées chargées, presque complètes et en soirée : de quoi voir chaque réglage.
 */
export function joursExemple(aujourdhui: string): Array<{ iso: string; creneaux: number[] }> {
  return Array.from({ length: 14 }, (_, i) => {
    const iso = decalerJour(aujourdhui, i);
    const jourSemaine = dateDepuisIso(iso).getDay();
    if (jourSemaine === 0 || jourSemaine === 1) return { iso, creneaux: [] };
    return { iso, creneaux: i === 0 ? [1020, 1080] : EXEMPLES[i % EXEMPLES.length] };
  });
}
