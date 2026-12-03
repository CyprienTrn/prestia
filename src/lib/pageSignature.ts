import { couleurTexte } from "@/lib/fideliteService";
import { GRILLE_DEFAUT, lireGrille, type GrilleSignature } from "@/lib/grilleReservation";

/* ================================================================== */
/* Formules                                                            */
/* ================================================================== */

export type Formule = "essentiel" | "signature";

export const FORMULES: Record<Formule, { nom: string; resume: string }> = {
  essentiel: { nom: "Essentiel", resume: "Votre page publique, prête à recevoir des réservations." },
  signature: { nom: "Signature", resume: "Une page à votre image : mise en page, textes, ambiance, sections sur mesure." },
};

/** Arguments affichés dans l'offre Signature. */
export const AVANTAGES_SIGNATURE = [
  { titre: "Votre ordre, vos sections", texte: "Déplacez, masquez, renommez chaque bloc et choisissez son fond." },
  { titre: "Neuf en-têtes", texte: "Vitrine, grande photo, moitié-moitié, mosaïque, portrait… et leurs réglages." },
  { titre: "Ambiances et typographies", texte: "Neuf ambiances prêtes, onze polices, vos couleurs, vos formes." },
  { titre: "Sections sur mesure", texte: "Galerie, chiffres clés, appel à réserver, à propos, questions fréquentes, liens." },
  { titre: "Grille de réservation à votre style", texte: "Emplacement, jours, forme des créneaux, couleurs et petits effets au survol." },
  { titre: "Bandeau d'annonce", texte: "Une offre, des congés, une nouveauté : affichés en haut de votre page." },
  { titre: "Aperçu ordinateur et téléphone", texte: "Vous voyez chaque réglage avant de le publier." },
] as const;

/* ================================================================== */
/* Modèle                                                              */
/* ================================================================== */

export const VERSION_CONFIG = 1;

export type Fond = "creme" | "blanc" | "nude" | "rose" | "sauge" | "sable" | "lilas" | "perle";
export type Police = "fraunces" | "playfair" | "cormorant" | "dmserif" | "bodoni" | "dmsans" | "poppins" | "josefin";
export type PoliceTexte = "dmsans" | "poppins" | "lora" | "nunito" | "montserrat";
export type Arrondis = "doux" | "arrondis" | "nets";
export type Densite = "aeree" | "compacte";
export type Largeur = "etroite" | "normale" | "large";
export type FormeBoutons = "pilule" | "arrondi" | "carre";
export type StyleTitres = "classique" | "souligne" | "numerote" | "centre";
export type Separateurs = "aucun" | "ligne" | "ornement";
export type Ombres = "aucune" | "douces" | "marquees";
export type DispositionEntete = "vitrine" | "couverture" | "centree" | "epuree" | "scindee" | "mosaique" | "carte" | "magazine" | "portrait";
export type Alignement = "gauche" | "centre";
export type HauteurEntete = "compacte" | "normale" | "ecran";
export type Voile = "leger" | "moyen" | "fort";
export type TailleTitre = "s" | "m" | "l" | "xl";
export type CotePhoto = "gauche" | "droite";
export type FormePhoto = "rectangle" | "arche" | "cercle";
export type StyleAnnonce = "teinte" | "sombre" | "doux";
export type IconeEngagement = "coeur" | "feuille" | "etoile" | "main" | "goutte" | "horloge";
export type FondSection = "auto" | "page" | "soutenu" | "blanc" | "teinte";

export type StyleSignature = {
  teinte: string;
  /** Couleur des détails (petits titres, icônes, ornements) ; null : la couleur principale. */
  accent: string | null;
  fond: Fond;
  /** Police des titres. */
  police: Police;
  policeTexte: PoliceTexte;
  arrondis: Arrondis;
  formeBoutons: FormeBoutons;
  densite: Densite;
  largeur: Largeur;
  styleTitres: StyleTitres;
  /** Titres de section dans la couleur principale. */
  titresEnCouleur: boolean;
  separateurs: Separateurs;
  ombres: Ombres;
  /** Une section sur deux sur un fond légèrement différent. */
  fondAlterne: boolean;
};

export type BoutonSecondaire = { actif: boolean; texte: string; /** Identifiant de la section visée. */ cible: string };

export type EnteteSignature = {
  disposition: DispositionEntete;
  /** Réalisation utilisée comme photo d'en-tête ; null : la première à la une. */
  photoId: string | null;
  surtitre: string;
  /** Vide : nom de l'atelier. */
  titre: string;
  /** Vide : description de la page. */
  accroche: string;
  bouton: string;
  boutonSecondaire: BoutonSecondaire;
  afficherSpecialites: boolean;
  afficherProchaineDispo: boolean;
  alignement: Alignement;
  hauteur: HauteurEntete;
  voile: Voile;
  tailleTitre: TailleTitre;
  cotePhoto: CotePhoto;
  formePhoto: FormePhoto;
};

export type AnnonceSignature = { active: boolean; texte: string; style: StyleAnnonce };

export type TypeNatif = "prestations" | "disponibilites" | "fidelite" | "realisations" | "infos";
export type TypeLibre = "apropos" | "texte" | "faq" | "engagements" | "liens" | "galerie" | "chiffres" | "appel";
export type TypeSection = TypeNatif | TypeLibre;

type BaseSection = {
  id: string;
  visible: boolean;
  /** Vide : titre par défaut de la section. */
  titre: string;
  sousTitre: string;
  fond: FondSection;
};

export type Question = { question: string; reponse: string };
export type Engagement = { icone: IconeEngagement; titre: string; texte: string };
export type Lien = { libelle: string; url: string };
export type Chiffre = { valeur: string; libelle: string };

export type Section =
  | (BaseSection & { type: TypeNatif })
  | (BaseSection & { type: "apropos"; texte: string; photoId: string | null; disposition: "photo-gauche" | "photo-droite" | "sans-photo" })
  | (BaseSection & { type: "texte"; texte: string; style: "normal" | "citation" | "encadre" })
  | (BaseSection & { type: "faq"; questions: Question[] })
  | (BaseSection & { type: "engagements"; points: Engagement[] })
  | (BaseSection & { type: "liens"; liens: Lien[] })
  | (BaseSection & { type: "galerie"; /** Vide : les réalisations à la une. */ photos: string[]; disposition: "grille" | "mosaique" | "bande" })
  | (BaseSection & { type: "chiffres"; points: Chiffre[] })
  | (BaseSection & { type: "appel"; texte: string; bouton: string; style: "teinte" | "doux" | "encadre" });

export type SectionDe<T extends TypeSection> = Extract<Section, { type: T }>;

export type ConfigSignature = {
  version: typeof VERSION_CONFIG;
  style: StyleSignature;
  entete: EnteteSignature;
  annonce: AnnonceSignature;
  /** Apparence et emplacement de la grille de réservation. */
  grille: GrilleSignature;
  sections: Section[];
};

/** Ce que le modèle a besoin de connaître de la page. */
export type ContextePage = { nomAtelier: string; description: string; teinte: string };

/* ================================================================== */
/* Catalogues                                                          */
/* ================================================================== */

export const LIMITES = {
  sections: 20,
  surtitre: 60,
  titreEntete: 80,
  accroche: 280,
  bouton: 30,
  annonce: 140,
  titreSection: 80,
  sousTitre: 200,
  texte: 2000,
  questions: 12,
  question: 160,
  reponse: 800,
  engagements: 6,
  titreEngagement: 60,
  texteEngagement: 200,
  liens: 6,
  libelleLien: 40,
  photosGalerie: 12,
  chiffres: 4,
  valeurChiffre: 14,
  libelleChiffre: 60,
  boutonAppel: 30,
} as const;

export const NATIFS: TypeNatif[] = ["prestations", "disponibilites", "fidelite", "realisations", "infos"];
export const estNatif = (type: TypeSection): type is TypeNatif => (NATIFS as string[]).includes(type);

type EntreeCatalogue = { type: TypeSection; libelle: string; description: string; titreDefaut: string; natif: boolean };

export const CATALOGUE_SECTIONS: Record<TypeSection, EntreeCatalogue> = {
  prestations: { type: "prestations", libelle: "Prestations", description: "Votre carte et la réservation. Toujours affichée.", titreDefaut: "Prestations", natif: true },
  disponibilites: { type: "disponibilites", libelle: "Disponibilités", description: "Les prochains créneaux libres.", titreDefaut: "Prochaines disponibilités", natif: true },
  fidelite: { type: "fidelite", libelle: "Carte de fidélité", description: "Votre programme, s'il est actif.", titreDefaut: "Carte de fidélité", natif: true },
  realisations: { type: "realisations", libelle: "Réalisations", description: "Les photos de votre portfolio.", titreDefaut: "Réalisations", natif: true },
  infos: { type: "infos", libelle: "Infos pratiques", description: "Lieu, horaires, contact et conditions.", titreDefaut: "Infos pratiques", natif: true },
  apropos: { type: "apropos", libelle: "À propos", description: "Votre parcours, votre façon de travailler, avec une photo.", titreDefaut: "À propos", natif: false },
  texte: { type: "texte", libelle: "Texte libre", description: "Un paragraphe, une citation ou un encadré.", titreDefaut: "", natif: false },
  faq: { type: "faq", libelle: "Questions fréquentes", description: "Les réponses aux questions qu'on vous pose souvent.", titreDefaut: "Questions fréquentes", natif: false },
  engagements: { type: "engagements", libelle: "Engagements", description: "Hygiène, produits, accueil : ce qui vous distingue.", titreDefaut: "Mes engagements", natif: false },
  liens: { type: "liens", libelle: "Liens", description: "Instagram, TikTok, votre site, une boutique…", titreDefaut: "Me retrouver", natif: false },
  galerie: { type: "galerie", libelle: "Galerie", description: "Une sélection de photos, en grille, en mosaïque ou en bande.", titreDefaut: "Mes créations", natif: false },
  chiffres: { type: "chiffres", libelle: "Chiffres clés", description: "Années d'expérience, poses réalisées, formations…", titreDefaut: "En quelques chiffres", natif: false },
  appel: { type: "appel", libelle: "Appel à réserver", description: "Un encart qui invite à prendre rendez-vous.", titreDefaut: "Prenez rendez-vous", natif: false },
};

/** Sections libres, dans l'ordre de la bibliothèque. */
export const LIBRES: TypeLibre[] = ["apropos", "galerie", "appel", "chiffres", "engagements", "faq", "texte", "liens"];

export const ICONES_ENGAGEMENT: Array<{ valeur: IconeEngagement; libelle: string }> = [
  { valeur: "coeur", libelle: "Cœur" },
  { valeur: "feuille", libelle: "Feuille" },
  { valeur: "etoile", libelle: "Étoile" },
  { valeur: "main", libelle: "Main" },
  { valeur: "goutte", libelle: "Goutte" },
  { valeur: "horloge", libelle: "Horloge" },
];

export const FONDS: Array<{ valeur: Fond; libelle: string; couleur: string; alterne: string }> = [
  { valeur: "creme", libelle: "Crème", couleur: "#FBF7F4", alterne: "#F4ECE6" },
  { valeur: "blanc", libelle: "Blanc", couleur: "#FFFFFF", alterne: "#F7F4F2" },
  { valeur: "nude", libelle: "Nude", couleur: "#F2E6E0", alterne: "#EADAD2" },
  { valeur: "rose", libelle: "Pétale", couleur: "#FBEFF1", alterne: "#F5E1E5" },
  { valeur: "sauge", libelle: "Sauge", couleur: "#F1F4EF", alterne: "#E5EBE2" },
  { valeur: "sable", libelle: "Sable", couleur: "#F8F3EA", alterne: "#EFE6D6" },
  { valeur: "lilas", libelle: "Lilas", couleur: "#F6F2F9", alterne: "#ECE3F2" },
  { valeur: "perle", libelle: "Perle", couleur: "#F5F5F3", alterne: "#EAEAE6" },
];

export const POLICES: Array<{ valeur: Police; libelle: string; famille: string; google: string | null }> = [
  { valeur: "fraunces", libelle: "Fraunces", famille: "Fraunces, Georgia, serif", google: null },
  { valeur: "playfair", libelle: "Playfair", famille: "'Playfair Display', Georgia, serif", google: "Playfair+Display:wght@500;600;700" },
  { valeur: "cormorant", libelle: "Cormorant", famille: "'Cormorant Garamond', Georgia, serif", google: "Cormorant+Garamond:wght@500;600;700" },
  { valeur: "dmserif", libelle: "DM Serif", famille: "'DM Serif Display', Georgia, serif", google: "DM+Serif+Display" },
  { valeur: "bodoni", libelle: "Bodoni", famille: "'Bodoni Moda', Georgia, serif", google: "Bodoni+Moda:wght@500;600;700" },
  { valeur: "dmsans", libelle: "DM Sans", famille: "'DM Sans', system-ui, sans-serif", google: null },
  { valeur: "poppins", libelle: "Poppins", famille: "Poppins, system-ui, sans-serif", google: "Poppins:wght@500;600;700" },
  { valeur: "josefin", libelle: "Josefin", famille: "'Josefin Sans', system-ui, sans-serif", google: "Josefin+Sans:wght@500;600;700" },
];

/** Polices du texte courant (paragraphes, boutons, listes). */
export const POLICES_TEXTE: Array<{ valeur: PoliceTexte; libelle: string; famille: string; google: string | null }> = [
  { valeur: "dmsans", libelle: "DM Sans", famille: "'DM Sans', system-ui, sans-serif", google: null },
  { valeur: "poppins", libelle: "Poppins", famille: "Poppins, system-ui, sans-serif", google: "Poppins:wght@400;500;600;700" },
  { valeur: "nunito", libelle: "Nunito", famille: "Nunito, system-ui, sans-serif", google: "Nunito:wght@400;600;700" },
  { valeur: "montserrat", libelle: "Montserrat", famille: "Montserrat, system-ui, sans-serif", google: "Montserrat:wght@400;500;600;700" },
  { valeur: "lora", libelle: "Lora", famille: "Lora, Georgia, serif", google: "Lora:wght@400;500;600;700" },
];

export const LARGEURS: Array<{ valeur: Largeur; libelle: string; pixels: number }> = [
  { valeur: "etroite", libelle: "Étroite", pixels: 960 },
  { valeur: "normale", libelle: "Normale", pixels: 1180 },
  { valeur: "large", libelle: "Large", pixels: 1360 },
];

export const FORMES_BOUTONS: Array<{ valeur: FormeBoutons; libelle: string; rayon: string }> = [
  { valeur: "pilule", libelle: "Pilule", rayon: "999px" },
  { valeur: "arrondi", libelle: "Arrondis", rayon: "10px" },
  { valeur: "carre", libelle: "Carrés", rayon: "2px" },
];

export const STYLES_TITRES: Array<{ valeur: StyleTitres; libelle: string }> = [
  { valeur: "classique", libelle: "Classiques" },
  { valeur: "souligne", libelle: "Soulignés" },
  { valeur: "numerote", libelle: "Numérotés" },
  { valeur: "centre", libelle: "Centrés" },
];

export const FONDS_SECTION: Array<{ valeur: FondSection; libelle: string }> = [
  { valeur: "auto", libelle: "Automatique" },
  { valeur: "page", libelle: "Fond de page" },
  { valeur: "soutenu", libelle: "Plus soutenu" },
  { valeur: "blanc", libelle: "Blanc" },
  { valeur: "teinte", libelle: "Teinté" },
];

export const ARRONDIS: Array<{ valeur: Arrondis; libelle: string; rayon: string; grand: string }> = [
  { valeur: "doux", libelle: "Doux", rayon: "12px", grand: "20px" },
  { valeur: "arrondis", libelle: "Très arrondis", rayon: "20px", grand: "32px" },
  { valeur: "nets", libelle: "Nets", rayon: "4px", grand: "6px" },
];

export const DISPOSITIONS_ENTETE: Array<{ valeur: DispositionEntete; libelle: string; description: string }> = [
  { valeur: "vitrine", libelle: "Vitrine", description: "Le texte d'un côté, une photo de l'autre." },
  { valeur: "couverture", libelle: "Grande photo", description: "Une photo pleine largeur, le titre par-dessus." },
  { valeur: "scindee", libelle: "Moitié-moitié", description: "La photo occupe toute une moitié de l'écran." },
  { valeur: "carte", libelle: "Carte", description: "Une grande photo, le texte dans un encart posé dessus." },
  { valeur: "mosaique", libelle: "Mosaïque", description: "Le texte à côté de quatre photos en quinconce." },
  { valeur: "centree", libelle: "Centré", description: "Titre centré, trois photos en dessous." },
  { valeur: "magazine", libelle: "Magazine", description: "Un très grand titre, puis une photo panoramique." },
  { valeur: "portrait", libelle: "Portrait", description: "Une photo ronde au centre, comme un profil." },
  { valeur: "epuree", libelle: "Épuré", description: "Un grand titre, sans photo." },
];

/** Ce que chaque disposition permet de régler. */
export const OPTIONS_ENTETE: Record<
  DispositionEntete,
  { photo: "une" | "plusieurs" | "aucune"; alignement: boolean; cote: boolean; forme: boolean; hauteur: boolean; voile: boolean }
> = {
  vitrine: { photo: "une", alignement: true, cote: true, forme: true, hauteur: false, voile: false },
  couverture: { photo: "une", alignement: true, cote: false, forme: false, hauteur: true, voile: true },
  scindee: { photo: "une", alignement: true, cote: true, forme: false, hauteur: true, voile: false },
  carte: { photo: "une", alignement: true, cote: false, forme: false, hauteur: true, voile: false },
  mosaique: { photo: "plusieurs", alignement: true, cote: true, forme: false, hauteur: false, voile: false },
  centree: { photo: "plusieurs", alignement: false, cote: false, forme: false, hauteur: false, voile: false },
  magazine: { photo: "une", alignement: true, cote: false, forme: false, hauteur: false, voile: false },
  portrait: { photo: "une", alignement: false, cote: false, forme: true, hauteur: false, voile: false },
  epuree: { photo: "aucune", alignement: true, cote: false, forme: false, hauteur: false, voile: false },
};

export const PALETTE_TEINTES = ["#7A2E4D", "#A8325E", "#B4456B", "#C0603F", "#47735C", "#2F5D6E", "#2F3E5C", "#2A1A24"] as const;

export type Ambiance = {
  id: string;
  nom: string;
  description: string;
  style: StyleSignature;
  entete: DispositionEntete;
  /** Réglages d'en-tête qui vont avec l'ambiance (le reste de l'en-tête est gardé). */
  reglagesEntete?: Partial<Pick<EnteteSignature, "alignement" | "formePhoto" | "tailleTitre" | "hauteur" | "voile">>;
};

const STYLE_BASE: StyleSignature = {
  teinte: "#7A2E4D",
  accent: null,
  fond: "creme",
  police: "fraunces",
  policeTexte: "dmsans",
  arrondis: "doux",
  formeBoutons: "pilule",
  densite: "aeree",
  largeur: "normale",
  styleTitres: "classique",
  titresEnCouleur: false,
  separateurs: "aucun",
  ombres: "douces",
  fondAlterne: false,
};

/** Points de départ en un clic : couleurs, polices, formes et en-tête vont ensemble. */
export const AMBIANCES: Ambiance[] = [
  { id: "prune", nom: "Prune signature", description: "L'élégance de Prestia.", entete: "vitrine", style: STYLE_BASE },
  { id: "petale", nom: "Pétale", description: "Douce et romantique.", entete: "centree",
    style: { ...STYLE_BASE, teinte: "#B4456B", fond: "rose", police: "cormorant", policeTexte: "nunito", arrondis: "arrondis", styleTitres: "centre", separateurs: "ornement", fondAlterne: true } },
  { id: "minimal", nom: "Minimal", description: "Noir, blanc, net.", entete: "epuree", reglagesEntete: { tailleTitre: "xl" },
    style: { ...STYLE_BASE, teinte: "#2A1A24", fond: "blanc", police: "dmsans", arrondis: "nets", formeBoutons: "carre", densite: "compacte", largeur: "large", styleTitres: "numerote", separateurs: "ligne", ombres: "aucune" } },
  { id: "sauge", nom: "Sauge", description: "Naturelle et apaisante.", entete: "vitrine", reglagesEntete: { formePhoto: "arche" },
    style: { ...STYLE_BASE, teinte: "#47735C", accent: "#A8875A", fond: "sauge", police: "dmserif", policeTexte: "lora", styleTitres: "souligne", fondAlterne: true } },
  { id: "terracotta", nom: "Terracotta", description: "Chaleureuse et solaire.", entete: "couverture", reglagesEntete: { voile: "moyen" },
    style: { ...STYLE_BASE, teinte: "#C0603F", fond: "sable", police: "poppins", policeTexte: "poppins", arrondis: "arrondis", titresEnCouleur: true } },
  { id: "editorial", nom: "Éditorial", description: "Comme un magazine.", entete: "magazine", reglagesEntete: { tailleTitre: "xl" },
    style: { ...STYLE_BASE, teinte: "#2F3E5C", fond: "creme", police: "playfair", policeTexte: "lora", arrondis: "nets", formeBoutons: "carre", styleTitres: "numerote", separateurs: "ligne", fondAlterne: true } },
  { id: "boheme", nom: "Bohème", description: "Arches, ocres et douceur.", entete: "vitrine", reglagesEntete: { formePhoto: "arche", alignement: "gauche" },
    style: { ...STYLE_BASE, teinte: "#8C4A32", accent: "#C29A6B", fond: "sable", police: "cormorant", policeTexte: "nunito", arrondis: "arrondis", styleTitres: "centre", separateurs: "ornement" } },
  { id: "studio", nom: "Studio", description: "Graphique et contrasté.", entete: "scindee", reglagesEntete: { hauteur: "ecran" },
    style: { ...STYLE_BASE, teinte: "#1F1A1C", accent: "#B4456B", fond: "perle", police: "bodoni", policeTexte: "montserrat", arrondis: "nets", formeBoutons: "carre", largeur: "large", styleTitres: "souligne", ombres: "aucune" } },
  { id: "pastel", nom: "Pastel", description: "Lilas, rondeurs et légèreté.", entete: "portrait", reglagesEntete: { formePhoto: "cercle" },
    style: { ...STYLE_BASE, teinte: "#7B4F9E", fond: "lilas", police: "josefin", policeTexte: "nunito", arrondis: "arrondis", styleTitres: "centre", ombres: "marquees", fondAlterne: true } },
];

/* ================================================================== */
/* Valeurs par défaut                                                  */
/* ================================================================== */

let compteur = 0;
/** Identifiant court et unique de section. */
export function nouvelId() {
  compteur = (compteur + 1) % 1_000_000;
  return `s${Date.now().toString(36)}${compteur.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Nouvelle section, avec des contenus d'exemple pour démarrer. */
export function nouvelleSection(type: TypeSection): Section {
  const base = { id: nouvelId(), visible: true, titre: "", sousTitre: "", fond: "auto" as const };
  switch (type) {
    case "apropos":
      return { ...base, type, texte: "", photoId: null, disposition: "photo-gauche" };
    case "texte":
      return { ...base, type, texte: "", style: "normal" };
    case "faq":
      return {
        ...base,
        type,
        questions: [
          { question: "Combien de temps tient une pose ?", reponse: "" },
          { question: "Faut-il venir sans vernis ?", reponse: "" },
        ],
      };
    case "engagements":
      return {
        ...base,
        type,
        points: [
          { icone: "goutte", titre: "Hygiène irréprochable", texte: "" },
          { icone: "feuille", titre: "Produits de qualité", texte: "" },
          { icone: "coeur", titre: "Un moment pour vous", texte: "" },
        ],
      };
    case "liens":
      return { ...base, type, liens: [{ libelle: "Instagram", url: "" }] };
    case "galerie":
      return { ...base, type, photos: [], disposition: "mosaique" };
    case "chiffres":
      // Vides : seuls les chiffres remplis s'affichent (pas de valeurs d'exemple publiées par mégarde).
      return { ...base, type, points: [{ valeur: "", libelle: "" }, { valeur: "", libelle: "" }, { valeur: "", libelle: "" }] };
    case "appel":
      return { ...base, type, texte: "", bouton: "Réserver", style: "teinte" };
    default:
      return { ...base, type };
  }
}

/** Section native, telle qu'elle apparaît dans une configuration neuve. */
const sectionNative = (type: TypeNatif, id: string = type, visible = true): Section => ({ id, type, visible, titre: "", sousTitre: "", fond: "auto" });

export const ENTETE_DEFAUT: EnteteSignature = {
  disposition: "vitrine",
  photoId: null,
  surtitre: "",
  titre: "",
  accroche: "",
  bouton: "Réserver",
  boutonSecondaire: { actif: false, texte: "Voir mes réalisations", cible: "realisations" },
  afficherSpecialites: true,
  afficherProchaineDispo: true,
  alignement: "gauche",
  hauteur: "normale",
  voile: "moyen",
  tailleTitre: "m",
  cotePhoto: "droite",
  formePhoto: "rectangle",
};

/** Configuration de départ : la page simple actuelle, aux couleurs de l'atelier. */
export function configParDefaut(page: ContextePage): ConfigSignature {
  return {
    version: VERSION_CONFIG,
    style: { ...STYLE_BASE, teinte: estTeinte(page.teinte) ? page.teinte : STYLE_BASE.teinte },
    entete: { ...ENTETE_DEFAUT, boutonSecondaire: { ...ENTETE_DEFAUT.boutonSecondaire } },
    annonce: { active: false, texte: "", style: "teinte" },
    grille: { ...GRILLE_DEFAUT },
    sections: NATIFS.map((type) => sectionNative(type)),
  };
}

/* ================================================================== */
/* Lecture sûre (tout JSON venu de la base passe par ici)              */
/* ================================================================== */

type Brut = Record<string, unknown>;
const objet = (v: unknown): Brut => (v && typeof v === "object" && !Array.isArray(v) ? (v as Brut) : {});
const tableau = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const chaine = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const booleen = (v: unknown, defaut: boolean) => (typeof v === "boolean" ? v : defaut);
function parmi<T extends string>(v: unknown, valeurs: readonly T[], defaut: T): T {
  return typeof v === "string" && (valeurs as readonly string[]).includes(v) ? (v as T) : defaut;
}
const estTeinte = (v: unknown): v is string => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v);

/** Adresse web sûre (http ou https uniquement) ; « instagram.com/x » devient « https://instagram.com/x ». */
export function urlSure(saisie: string): string | null {
  const brute = saisie.trim();
  if (!brute) return null;
  const avecProtocole = /^[a-z][a-z0-9+.-]*:/i.test(brute) ? brute : `https://${brute}`;
  try {
    const url = new URL(avecProtocole);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.href;
  } catch {
    return null;
  }
}

function lireSection(brut: unknown): Section | null {
  const s = objet(brut);
  const type = parmi<TypeSection>(s.type, Object.keys(CATALOGUE_SECTIONS) as TypeSection[], "texte");
  if (s.type !== type) return null;
  const base = {
    id: typeof s.id === "string" && /^[\w-]{1,40}$/.test(s.id) ? s.id : nouvelId(),
    visible: booleen(s.visible, true),
    titre: chaine(s.titre, LIMITES.titreSection),
    sousTitre: chaine(s.sousTitre, LIMITES.sousTitre),
    fond: parmi(s.fond, FONDS_SECTION.map((f) => f.valeur), "auto"),
  };
  switch (type) {
    case "apropos":
      return {
        ...base,
        type,
        texte: chaine(s.texte, LIMITES.texte),
        photoId: typeof s.photoId === "string" ? s.photoId.slice(0, 64) : null,
        disposition: parmi(s.disposition, ["photo-gauche", "photo-droite", "sans-photo"] as const, "photo-gauche"),
      };
    case "texte":
      return { ...base, type, texte: chaine(s.texte, LIMITES.texte), style: parmi(s.style, ["normal", "citation", "encadre"] as const, "normal") };
    case "faq":
      return {
        ...base,
        type,
        questions: tableau(s.questions)
          .slice(0, LIMITES.questions)
          .map((q) => ({ question: chaine(objet(q).question, LIMITES.question), reponse: chaine(objet(q).reponse, LIMITES.reponse) })),
      };
    case "engagements":
      return {
        ...base,
        type,
        points: tableau(s.points)
          .slice(0, LIMITES.engagements)
          .map((p) => ({
            icone: parmi(objet(p).icone, ICONES_ENGAGEMENT.map((i) => i.valeur), "coeur"),
            titre: chaine(objet(p).titre, LIMITES.titreEngagement),
            texte: chaine(objet(p).texte, LIMITES.texteEngagement),
          })),
      };
    case "liens":
      return {
        ...base,
        type,
        // Les adresses invalides sont gardées vides dans l'éditeur, jamais affichées.
        liens: tableau(s.liens)
          .slice(0, LIMITES.liens)
          .map((l) => ({ libelle: chaine(objet(l).libelle, LIMITES.libelleLien), url: chaine(objet(l).url, 500) })),
      };
    case "galerie":
      return {
        ...base,
        type,
        photos: [...new Set(tableau(s.photos).filter((id): id is string => typeof id === "string").map((id) => id.slice(0, 64)))].slice(0, LIMITES.photosGalerie),
        disposition: parmi(s.disposition, ["grille", "mosaique", "bande"] as const, "mosaique"),
      };
    case "chiffres":
      return {
        ...base,
        type,
        points: tableau(s.points)
          .slice(0, LIMITES.chiffres)
          .map((p) => ({ valeur: chaine(objet(p).valeur, LIMITES.valeurChiffre), libelle: chaine(objet(p).libelle, LIMITES.libelleChiffre) })),
      };
    case "appel":
      return {
        ...base,
        type,
        texte: chaine(s.texte, LIMITES.sousTitre),
        bouton: chaine(s.bouton, LIMITES.boutonAppel) || "Réserver",
        style: parmi(s.style, ["teinte", "doux", "encadre"] as const, "teinte"),
      };
    default:
      return { ...base, type };
  }
}

/**
 * Configuration lue dans la base (brouillon ou version publiée), toujours valide en sortie :
 * valeurs inconnues remplacées, textes tronqués, sections invalides ignorées, sections natives uniques,
 * prestations toujours présentes et visibles, natives manquantes ajoutées (masquées) pour pouvoir les réafficher.
 */
export function lireConfig(brut: unknown, page: ContextePage): ConfigSignature {
  const defaut = configParDefaut(page);
  const c = objet(brut);
  if (Object.keys(c).length === 0) return defaut;

  const st = objet(c.style);
  const ds = defaut.style;
  const style: StyleSignature = {
    teinte: estTeinte(st.teinte) ? st.teinte : ds.teinte,
    accent: estTeinte(st.accent) ? st.accent : null,
    fond: parmi(st.fond, FONDS.map((f) => f.valeur), ds.fond),
    police: parmi(st.police, POLICES.map((p) => p.valeur), ds.police),
    policeTexte: parmi(st.policeTexte, POLICES_TEXTE.map((p) => p.valeur), ds.policeTexte),
    arrondis: parmi(st.arrondis, ARRONDIS.map((a) => a.valeur), ds.arrondis),
    formeBoutons: parmi(st.formeBoutons, FORMES_BOUTONS.map((f) => f.valeur), ds.formeBoutons),
    densite: parmi(st.densite, ["aeree", "compacte"] as const, ds.densite),
    largeur: parmi(st.largeur, LARGEURS.map((l) => l.valeur), ds.largeur),
    styleTitres: parmi(st.styleTitres, STYLES_TITRES.map((t) => t.valeur), ds.styleTitres),
    titresEnCouleur: booleen(st.titresEnCouleur, ds.titresEnCouleur),
    separateurs: parmi(st.separateurs, ["aucun", "ligne", "ornement"] as const, ds.separateurs),
    ombres: parmi(st.ombres, ["aucune", "douces", "marquees"] as const, ds.ombres),
    fondAlterne: booleen(st.fondAlterne, ds.fondAlterne),
  };

  const e = objet(c.entete);
  const de = ENTETE_DEFAUT;
  const disposition = parmi(e.disposition, DISPOSITIONS_ENTETE.map((d) => d.valeur), de.disposition);
  const second = objet(e.boutonSecondaire);
  const entete: EnteteSignature = {
    disposition,
    photoId: typeof e.photoId === "string" ? e.photoId.slice(0, 64) : null,
    surtitre: chaine(e.surtitre, LIMITES.surtitre),
    titre: chaine(e.titre, LIMITES.titreEntete),
    accroche: chaine(e.accroche, LIMITES.accroche),
    bouton: chaine(e.bouton, LIMITES.bouton) || de.bouton,
    boutonSecondaire: {
      actif: booleen(second.actif, false),
      texte: chaine(second.texte, LIMITES.bouton) || de.boutonSecondaire.texte,
      cible: typeof second.cible === "string" && /^[\w-]{1,40}$/.test(second.cible) ? second.cible : de.boutonSecondaire.cible,
    },
    afficherSpecialites: booleen(e.afficherSpecialites, true),
    afficherProchaineDispo: booleen(e.afficherProchaineDispo, true),
    alignement: parmi(e.alignement, ["gauche", "centre"] as const, de.alignement),
    hauteur: parmi(e.hauteur, ["compacte", "normale", "ecran"] as const, de.hauteur),
    voile: parmi(e.voile, ["leger", "moyen", "fort"] as const, de.voile),
    // Les pages enregistrées avant ce réglage gardent leur grand titre en épuré.
    tailleTitre: parmi(e.tailleTitre, ["s", "m", "l", "xl"] as const, disposition === "epuree" ? "l" : de.tailleTitre),
    cotePhoto: parmi(e.cotePhoto, ["gauche", "droite"] as const, de.cotePhoto),
    formePhoto: parmi(e.formePhoto, ["rectangle", "arche", "cercle"] as const, disposition === "portrait" ? "cercle" : de.formePhoto),
  };

  const a = objet(c.annonce);
  const annonce: AnnonceSignature = {
    active: booleen(a.active, false),
    texte: chaine(a.texte, LIMITES.annonce),
    style: parmi(a.style, ["teinte", "sombre", "doux"] as const, "teinte"),
  };

  // Pages enregistrées avant ce réglage : la grille d'origine.
  const grille = lireGrille(c.grille);

  // Liste illisible : on repart des sections de la page simple, toutes visibles.
  if (!Array.isArray(c.sections)) return { version: VERSION_CONFIG, style, entete, annonce, grille, sections: defaut.sections };

  const sections: Section[] = [];
  const ids = new Set<string>();
  for (const brute of tableau(c.sections)) {
    if (sections.length >= LIMITES.sections) break;
    const section = lireSection(brute);
    if (!section) continue;
    if (estNatif(section.type) && sections.some((s) => s.type === section.type)) continue;
    if (ids.has(section.id)) section.id = nouvelId();
    ids.add(section.id);
    sections.push(section);
  }
  for (const type of NATIFS) {
    if (!sections.some((s) => s.type === type)) {
      sections.push(sectionNative(type, ids.has(type) ? nouvelId() : type, type === "prestations"));
    }
  }
  const prestations = sections.find((s) => s.type === "prestations");
  if (prestations) prestations.visible = true;

  return { version: VERSION_CONFIG, style, entete, annonce, grille, sections };
}

/* ================================================================== */
/* Opérations de l'éditeur (toujours une nouvelle configuration)       */
/* ================================================================== */

export function deplacerSection(config: ConfigSignature, id: string, decalage: number): ConfigSignature {
  const depart = config.sections.findIndex((s) => s.id === id);
  return depart < 0 ? config : deplacerVers(config, depart, depart + decalage);
}

/** Glisser-déposer : la section à la position `de` va à la position `vers`. */
export function deplacerVers(config: ConfigSignature, de: number, vers: number): ConfigSignature {
  const cible = Math.max(0, Math.min(config.sections.length - 1, vers));
  if (de === cible || de < 0 || de >= config.sections.length) return config;
  const sections = [...config.sections];
  const [section] = sections.splice(de, 1);
  sections.splice(cible, 0, section);
  return { ...config, sections };
}

export function basculerSection(config: ConfigSignature, id: string): ConfigSignature {
  return {
    ...config,
    sections: config.sections.map((s) => (s.id === id && s.type !== "prestations" ? { ...s, visible: !s.visible } : s)),
  };
}

export function majSection(config: ConfigSignature, id: string, modification: Partial<Section>): ConfigSignature {
  return {
    ...config,
    sections: config.sections.map((s) => (s.id === id ? ({ ...s, ...modification, id: s.id, type: s.type } as Section) : s)),
  };
}

/** Ajoute une section libre (ou réaffiche une section native masquée) après `apres`, sinon à la fin. */
export function ajouterSection(config: ConfigSignature, type: TypeSection, apres?: string): { config: ConfigSignature; id: string } {
  if (estNatif(type)) {
    const existante = config.sections.find((s) => s.type === type);
    if (existante) return { config: majSection(config, existante.id, { visible: true }), id: existante.id };
  }
  if (config.sections.length >= LIMITES.sections) return { config, id: "" };
  const section = nouvelleSection(type);
  const sections = [...config.sections];
  const position = apres ? sections.findIndex((s) => s.id === apres) + 1 : sections.length;
  sections.splice(position > 0 ? position : sections.length, 0, section);
  return { config: { ...config, sections }, id: section.id };
}

/** Seules les sections libres se suppriment ; les natives se masquent. */
export function supprimerSection(config: ConfigSignature, id: string): ConfigSignature {
  return { ...config, sections: config.sections.filter((s) => s.id !== id || estNatif(s.type)) };
}

export function dupliquerSection(config: ConfigSignature, id: string): { config: ConfigSignature; id: string } {
  const index = config.sections.findIndex((s) => s.id === id);
  const source = config.sections[index];
  if (!source || estNatif(source.type) || config.sections.length >= LIMITES.sections) return { config, id: "" };
  const copie = { ...structuredClone(source), id: nouvelId() } as Section;
  const sections = [...config.sections];
  sections.splice(index + 1, 0, copie);
  return { config: { ...config, sections }, id: copie.id };
}

export function appliquerAmbiance(config: ConfigSignature, ambiance: Ambiance): ConfigSignature {
  return {
    ...config,
    style: { ...ambiance.style },
    entete: { ...config.entete, ...ambiance.reglagesEntete, disposition: ambiance.entete },
  };
}

/** L'ambiance dont la configuration a exactement le style et l'en-tête. */
export function ambianceActive(config: ConfigSignature) {
  return AMBIANCES.find(
    (a) =>
      memeConfig(a.style, config.style) &&
      a.entete === config.entete.disposition &&
      Object.entries(a.reglagesEntete ?? {}).every(([cle, valeur]) => config.entete[cle as keyof EnteteSignature] === valeur),
  )?.id;
}

/** Changer de disposition règle aussi la forme de photo qui lui va (ronde pour le portrait). */
export function changerDisposition(config: ConfigSignature, disposition: DispositionEntete): ConfigSignature {
  const entete = { ...config.entete, disposition };
  if (disposition === "portrait" && config.entete.formePhoto === "rectangle") entete.formePhoto = "cercle";
  if (config.entete.disposition === "portrait" && disposition !== "portrait" && config.entete.formePhoto === "cercle") entete.formePhoto = "rectangle";
  return { ...config, entete };
}

/* ================================================================== */
/* Affichage                                                           */
/* ================================================================== */

/** Titre affiché d'une section : celui choisi, sinon celui par défaut. */
export const titreSection = (section: Section) => section.titre.trim() || CATALOGUE_SECTIONS[section.type].titreDefaut;

/** Nom d'une section dans l'éditeur (« Texte libre · Mon histoire »). */
export function nomSection(section: Section) {
  const libelle = CATALOGUE_SECTIONS[section.type].libelle;
  const titre = section.titre.trim();
  return titre && titre !== libelle ? `${libelle} · ${titre}` : libelle;
}

/** Une teinte trop claire rend les boutons (texte blanc) illisibles. */
export const teinteLisible = (teinte: string) => couleurTexte(teinte) === "#FFFFFF";

export const fondDe = (fond: Fond) => FONDS.find((f) => f.valeur === fond) ?? FONDS[0];
export const policeDe = (police: Police) => POLICES.find((p) => p.valeur === police) ?? POLICES[0];
export const arrondisDe = (arrondis: Arrondis) => ARRONDIS.find((a) => a.valeur === arrondis) ?? ARRONDIS[0];
export const policeTexteDe = (police: PoliceTexte) => POLICES_TEXTE.find((p) => p.valeur === police) ?? POLICES_TEXTE[0];
export const largeurDe = (largeur: Largeur) => LARGEURS.find((l) => l.valeur === largeur) ?? LARGEURS[1];
export const formeBoutonsDe = (forme: FormeBoutons) => FORMES_BOUTONS.find((f) => f.valeur === forme) ?? FORMES_BOUTONS[0];
/** Couleur des détails : l'accent choisi, sinon la couleur principale. */
export const accentDe = (style: StyleSignature) => style.accent ?? style.teinte;

const urlGoogle = (google: string | null) => (google ? `https://fonts.googleapis.com/css2?family=${google}&display=swap` : null);

/** Feuille Google Fonts à charger pour une police des titres (null : déjà fournie par l'application). */
export const urlPolice = (police: Police) => urlGoogle(policeDe(police).google);
export const urlPoliceTexte = (police: PoliceTexte) => urlGoogle(policeTexteDe(police).google);

/** Config équivalentes (pour savoir si le brouillon diffère de la version publiée). */
export const memeConfig = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
