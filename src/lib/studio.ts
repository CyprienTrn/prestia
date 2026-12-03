import { formatDuree, formatPrix } from "@/lib/affichage";
import { POLICES, POLICES_TEXTE } from "@/lib/pageSignature";

/**
 * Studio : visuels pour Instagram et TikTok (carte des prestations, photo d'une pose).
 * Un visuel est un document : un fond et des calques posés librement (texte, @, carte, photo, forme).
 * Ce fichier ne dépend d'aucune interface ni du navigateur : modèle, lecture sûre, mise en page, retouches.
 * Le dessin est dans studioRendu.ts, les modèles prêts à l'emploi dans studioModeles.ts.
 */

export const VERSION_STUDIO = 1;

/* ================================================================== */
/* Formats                                                             */
/* ================================================================== */

export type TypeVisuel = "carte" | "photo";
export type FormatVisuel = "post" | "carre" | "story";

export const FORMATS: Record<FormatVisuel, { largeur: number; hauteur: number; libelle: string; usage: string }> = {
  post: { largeur: 1080, hauteur: 1350, libelle: "Publication", usage: "Instagram, format 4:5" },
  carre: { largeur: 1080, hauteur: 1080, libelle: "Carré", usage: "Instagram, Facebook" },
  story: { largeur: 1080, hauteur: 1920, libelle: "Story et vidéo", usage: "Stories, Reels, TikTok" },
};

/* ================================================================== */
/* Polices                                                             */
/* ================================================================== */

export type PoliceStudio = { valeur: string; libelle: string; famille: string; google: string | null };

/** Polices des pages Signature, plus deux écritures manuscrites. */
export const POLICES_STUDIO: PoliceStudio[] = [
  ...POLICES,
  ...POLICES_TEXTE.filter((p) => !POLICES.some((q) => q.valeur === p.valeur)),
  { valeur: "allura", libelle: "Allura", famille: "Allura, cursive", google: "Allura" },
  { valeur: "dancing", libelle: "Dancing Script", famille: "'Dancing Script', cursive", google: "Dancing+Script:wght@500;700" },
];

export const policeStudio = (valeur: string) => POLICES_STUDIO.find((p) => p.valeur === valeur) ?? POLICES_STUDIO[0];
export const urlPoliceStudio = (valeur: string) => {
  const g = policeStudio(valeur).google;
  return g ? `https://fonts.googleapis.com/css2?family=${g}&display=swap` : null;
};

/* ================================================================== */
/* Document                                                            */
/* ================================================================== */

export type Filtres = { luminosite: number; contraste: number; saturation: number; chaleur: number; flou: number };
export const FILTRES_NEUTRES: Filtres = { luminosite: 0, contraste: 0, saturation: 0, chaleur: 0, flou: 0 };

/** Photo cadrée : zoom (1 = remplit le cadre) et position (-1 à 1 : d'un bord à l'autre). */
export type ImageVisuel = { source: string | null; zoom: number; x: number; y: number; filtres: Filtres; miroir: boolean };
export const imageVide = (source: string | null = null): ImageVisuel => ({ source, zoom: 1, x: 0, y: 0, filtres: { ...FILTRES_NEUTRES }, miroir: false });

export type FondVisuel = {
  couleur: string;
  /** Seconde couleur d'un dégradé (null : couleur unie). */
  degrade: string | null;
  angle: number;
  image: ImageVisuel | null;
  /** Voile posé sur la photo de fond, pour la lisibilité du texte. */
  voile: { couleur: string; opacite: number };
};

export type Alignement = "gauche" | "centre" | "droite";

export type StyleTexte = {
  police: string;
  taille: number;
  graisse: 400 | 500 | 600 | 700;
  couleur: string;
  align: Alignement;
  interligne: number;
  espacement: number;
  majuscules: boolean;
  italique: boolean;
  ombre: boolean;
  /** Pastille derrière le texte (null : aucune). */
  fond: { couleur: string; opacite: number; marge: number; rayon: number } | null;
};

/** Rôle d'un calque dans un modèle : le mode rapide le retrouve pour le régler. */
export type Role = "titre" | "sousTitre" | "legende" | "pseudoAtelier" | "pseudoCliente" | "carte" | "photo" | "photo2" | "decor";

type BaseCalque = {
  id: string;
  role: Role | null;
  x: number;
  y: number;
  largeur: number;
  rotation: number;
  opacite: number;
  masque: boolean;
  verrouille: boolean;
};

export type SourcePseudo = "atelier" | "cliente" | "manuel";

export type StyleCarte = {
  police: string;
  policePrix: string;
  taille: number;
  couleur: string;
  couleurPrix: string;
  couleurDetail: string;
  align: "gauche" | "centre";
  separateur: "points" | "ligne" | "aucun";
  categories: boolean;
  durees: boolean;
  descriptions: boolean;
  /** Espace entre deux prestations, en part de la taille du texte. */
  espacement: number;
  /** Prestations affichées, dans l'ordre ; vide : toutes celles proposées en ligne. */
  prestations: string[];
  /** Hauteur à ne pas dépasser : le texte rétrécit pour tenir. */
  hauteurMax: number;
};

export type CalqueTexte = BaseCalque & { type: "texte"; texte: string; style: StyleTexte };
export type CalquePseudo = BaseCalque & { type: "pseudo"; source: SourcePseudo; valeur: string; prefixe: string; icone: boolean; style: StyleTexte };
export type CalqueCarte = BaseCalque & { type: "carte"; carte: StyleCarte };
export type FormePhoto = "rectangle" | "arrondi" | "arche" | "cercle";
export type CalqueImage = BaseCalque & {
  type: "image";
  hauteur: number;
  image: ImageVisuel;
  forme: FormePhoto;
  bordure: { couleur: string; epaisseur: number } | null;
  ombre: boolean;
};
export type CalqueForme = BaseCalque & { type: "forme"; hauteur: number; forme: "rectangle" | "cercle"; couleur: string; rayon: number; contour: number };

export type Calque = CalqueTexte | CalquePseudo | CalqueCarte | CalqueImage | CalqueForme;
export type TypeCalque = Calque["type"];

export type DocumentVisuel = {
  version: number;
  type: TypeVisuel;
  format: FormatVisuel;
  fond: FondVisuel;
  calques: Calque[];
};

/* ================================================================== */
/* Données affichées                                                   */
/* ================================================================== */

export type PrestationCarte = { id: string; nom: string; categorie: string; prixCentimes: number; dureeMinutes: number; description: string };

/** Ce que les calques automatiques affichent : comptes Instagram, prestations. */
export type DonneesVisuel = {
  nomAtelier: string;
  instagramAtelier: string;
  instagramCliente: string;
  prestations: PrestationCarte[];
};

/* ================================================================== */
/* Création                                                            */
/* ================================================================== */

let compteur = 0;
export function nouvelId() {
  compteur = (compteur + 1) % 1_000_000;
  return `c${Date.now().toString(36)}${compteur.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export const STYLE_TEXTE: StyleTexte = {
  police: "dmsans",
  taille: 48,
  graisse: 500,
  couleur: "#2A1A24",
  align: "centre",
  interligne: 1.2,
  espacement: 0,
  majuscules: false,
  italique: false,
  ombre: false,
  fond: null,
};

export const STYLE_CARTE: StyleCarte = {
  police: "dmsans",
  policePrix: "dmsans",
  taille: 38,
  couleur: "#2A1A24",
  couleurPrix: "#7A2E4D",
  couleurDetail: "#6B5761",
  align: "gauche",
  separateur: "points",
  categories: true,
  durees: true,
  descriptions: false,
  espacement: 0.7,
  prestations: [],
  hauteurMax: 900,
};

const base = (role: Role | null, x: number, y: number, largeur: number): BaseCalque => ({
  id: nouvelId(),
  role,
  x,
  y,
  largeur,
  rotation: 0,
  opacite: 1,
  masque: false,
  verrouille: false,
});

export function calqueTexte(texte: string, x: number, y: number, largeur: number, style: Partial<StyleTexte> = {}, role: Role | null = null): CalqueTexte {
  return { ...base(role, x, y, largeur), type: "texte", texte, style: { ...STYLE_TEXTE, ...style } };
}

export function calquePseudo(source: SourcePseudo, x: number, y: number, largeur: number, style: Partial<StyleTexte> = {}, role: Role | null = null, valeur = ""): CalquePseudo {
  return { ...base(role, x, y, largeur), type: "pseudo", source, valeur, prefixe: "", icone: true, style: { ...STYLE_TEXTE, taille: 34, ...style } };
}

export function calqueCarte(x: number, y: number, largeur: number, carte: Partial<StyleCarte> = {}): CalqueCarte {
  return { ...base("carte", x, y, largeur), type: "carte", carte: { ...STYLE_CARTE, ...carte } };
}

export function calqueImage(source: string | null, x: number, y: number, largeur: number, hauteur: number, modif: Partial<Omit<CalqueImage, "type">> = {}, role: Role | null = "photo"): CalqueImage {
  return { ...base(role, x, y, largeur), type: "image", hauteur, image: imageVide(source), forme: "rectangle", bordure: null, ombre: false, ...modif };
}

export function calqueForme(x: number, y: number, largeur: number, hauteur: number, couleur: string, modif: Partial<Omit<CalqueForme, "type">> = {}): CalqueForme {
  return { ...base("decor", x, y, largeur), type: "forme", hauteur, forme: "rectangle", couleur, rayon: 0, contour: 0, ...modif };
}

export function fondUni(couleur: string, image: ImageVisuel | null = null, voile = { couleur: "#000000", opacite: 0 }): FondVisuel {
  return { couleur, degrade: null, angle: 180, image, voile };
}

/** Calque ajouté en mode libre, au centre du visuel. */
export function nouveauCalque(type: TypeCalque, doc: DocumentVisuel, couleur = "#2A1A24"): Calque {
  const { largeur: W, hauteur: H } = FORMATS[doc.format];
  switch (type) {
    case "texte":
      return calqueTexte("Votre texte", W / 2 - 360, H / 2 - 40, 720, { taille: 64, couleur });
    case "pseudo":
      return calquePseudo(doc.type === "photo" ? "cliente" : "atelier", W / 2 - 300, H / 2 - 30, 600, { couleur });
    case "carte":
      return calqueCarte(100, 200, W - 200, { couleur, hauteurMax: H - 400 });
    case "image":
      return calqueImage(null, W / 2 - 250, H / 2 - 300, 500, 600, { forme: "arrondi" }, null);
    case "forme":
      return calqueForme(W / 2 - 200, H / 2 - 4, 400, 8, couleur, { rayon: 4 });
  }
}

/* ================================================================== */
/* Lecture sûre                                                        */
/* ================================================================== */

const objet = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const nombre = (v: unknown, min: number, max: number, defaut: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut);
const booleen = (v: unknown, defaut: boolean) => (typeof v === "boolean" ? v : defaut);
const chaine = (v: unknown, max: number, defaut = "") => (typeof v === "string" ? v.slice(0, max) : defaut);
function parmi<T extends string | number>(v: unknown, valeurs: readonly T[], defaut: T): T {
  return (valeurs as readonly unknown[]).includes(v) ? (v as T) : defaut;
}
export const estCouleur = (v: unknown): v is string => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v);
const couleur = (v: unknown, defaut: string) => (estCouleur(v) ? v.toUpperCase() : defaut);
/** Adresse d'image acceptée : https, ou image locale (blob:, data:image) le temps de la session. */
export const sourceSure = (v: unknown): string | null =>
  typeof v === "string" && v.length <= 3_000_000 && (/^https:\/\//.test(v) || /^blob:/.test(v) || /^data:image\/(png|jpe?g|webp);base64,/.test(v) || /^\/[^/]/.test(v)) ? v : null;

const POLICES_VALIDES = POLICES_STUDIO.map((p) => p.valeur);
const ROLES: readonly Role[] = ["titre", "sousTitre", "legende", "pseudoAtelier", "pseudoCliente", "carte", "photo", "photo2", "decor"];
const LIMITE_TEXTE = 600;
const MARGE = 4000;

function lireImage(v: unknown): ImageVisuel {
  const i = objet(v);
  const f = objet(i.filtres);
  return {
    source: sourceSure(i.source),
    zoom: nombre(i.zoom, 1, 5, 1),
    x: nombre(i.x, -1, 1, 0),
    y: nombre(i.y, -1, 1, 0),
    filtres: {
      luminosite: nombre(f.luminosite, -100, 100, 0),
      contraste: nombre(f.contraste, -100, 100, 0),
      saturation: nombre(f.saturation, -100, 100, 0),
      chaleur: nombre(f.chaleur, -100, 100, 0),
      flou: nombre(f.flou, 0, 30, 0),
    },
    miroir: booleen(i.miroir, false),
  };
}

function lireStyleTexte(v: unknown): StyleTexte {
  const s = objet(v);
  const fond = s.fond ? objet(s.fond) : null;
  return {
    police: parmi(s.police, POLICES_VALIDES, STYLE_TEXTE.police),
    taille: nombre(s.taille, 10, 400, STYLE_TEXTE.taille),
    graisse: parmi(s.graisse, [400, 500, 600, 700] as const, STYLE_TEXTE.graisse),
    couleur: couleur(s.couleur, STYLE_TEXTE.couleur),
    align: parmi(s.align, ["gauche", "centre", "droite"] as const, STYLE_TEXTE.align),
    interligne: nombre(s.interligne, 0.8, 3, STYLE_TEXTE.interligne),
    espacement: nombre(s.espacement, -5, 40, 0),
    majuscules: booleen(s.majuscules, false),
    italique: booleen(s.italique, false),
    ombre: booleen(s.ombre, false),
    fond: fond
      ? { couleur: couleur(fond.couleur, "#FFFFFF"), opacite: nombre(fond.opacite, 0, 1, 1), marge: nombre(fond.marge, 0, 120, 24), rayon: nombre(fond.rayon, 0, 999, 999) }
      : null,
  };
}

function lireCalque(v: unknown): Calque | null {
  const c = objet(v);
  const type = c.type;
  const commun: BaseCalque = {
    id: typeof c.id === "string" && /^[\w-]{1,40}$/.test(c.id) ? c.id : nouvelId(),
    role: (ROLES as readonly unknown[]).includes(c.role) ? (c.role as Role) : null,
    x: nombre(c.x, -MARGE, MARGE, 0),
    y: nombre(c.y, -MARGE, MARGE, 0),
    largeur: nombre(c.largeur, 10, MARGE, 400),
    rotation: nombre(c.rotation, -180, 180, 0),
    opacite: nombre(c.opacite, 0, 1, 1),
    masque: booleen(c.masque, false),
    verrouille: booleen(c.verrouille, false),
  };
  switch (type) {
    case "texte":
      return { ...commun, type, texte: chaine(c.texte, LIMITE_TEXTE), style: lireStyleTexte(c.style) };
    case "pseudo":
      return {
        ...commun,
        type,
        source: parmi(c.source, ["atelier", "cliente", "manuel"] as const, "atelier"),
        valeur: nettoyerPseudo(chaine(c.valeur, 60)),
        prefixe: chaine(c.prefixe, 40),
        icone: booleen(c.icone, true),
        style: lireStyleTexte(c.style),
      };
    case "carte": {
      const s = objet(c.carte);
      return {
        ...commun,
        type,
        carte: {
          police: parmi(s.police, POLICES_VALIDES, STYLE_CARTE.police),
          policePrix: parmi(s.policePrix, POLICES_VALIDES, STYLE_CARTE.policePrix),
          taille: nombre(s.taille, 14, 120, STYLE_CARTE.taille),
          couleur: couleur(s.couleur, STYLE_CARTE.couleur),
          couleurPrix: couleur(s.couleurPrix, STYLE_CARTE.couleurPrix),
          couleurDetail: couleur(s.couleurDetail, STYLE_CARTE.couleurDetail),
          align: parmi(s.align, ["gauche", "centre"] as const, STYLE_CARTE.align),
          separateur: parmi(s.separateur, ["points", "ligne", "aucun"] as const, STYLE_CARTE.separateur),
          categories: booleen(s.categories, true),
          durees: booleen(s.durees, true),
          descriptions: booleen(s.descriptions, false),
          espacement: nombre(s.espacement, 0, 3, STYLE_CARTE.espacement),
          prestations: Array.isArray(s.prestations)
            ? [...new Set(s.prestations.filter((id): id is string => typeof id === "string" && id.length <= 64))].slice(0, 100)
            : [],
          hauteurMax: nombre(s.hauteurMax, 100, MARGE, STYLE_CARTE.hauteurMax),
        },
      };
    }
    case "image": {
      const b = c.bordure ? objet(c.bordure) : null;
      return {
        ...commun,
        type,
        hauteur: nombre(c.hauteur, 10, MARGE, 400),
        image: lireImage(c.image),
        forme: parmi(c.forme, ["rectangle", "arrondi", "arche", "cercle"] as const, "rectangle"),
        bordure: b ? { couleur: couleur(b.couleur, "#FFFFFF"), epaisseur: nombre(b.epaisseur, 0, 120, 16) } : null,
        ombre: booleen(c.ombre, false),
      };
    }
    case "forme":
      return {
        ...commun,
        type,
        hauteur: nombre(c.hauteur, 1, MARGE, 100),
        forme: parmi(c.forme, ["rectangle", "cercle"] as const, "rectangle"),
        couleur: couleur(c.couleur, "#7A2E4D"),
        rayon: nombre(c.rayon, 0, 2000, 0),
        contour: nombre(c.contour, 0, 60, 0),
      };
    default:
      return null;
  }
}

/** Document lu (modèle enregistré, brouillon) : toujours valide en sortie ; null si ce n'en est pas un. */
export function lireDocument(brut: unknown): DocumentVisuel | null {
  const d = objet(brut);
  if (d.type !== "carte" && d.type !== "photo") return null;
  const f = objet(d.fond);
  const v = objet(f.voile);
  return {
    version: VERSION_STUDIO,
    type: d.type,
    format: parmi(d.format, ["post", "carre", "story"] as const, "post"),
    fond: {
      couleur: couleur(f.couleur, "#FBF7F4"),
      degrade: estCouleur(f.degrade) ? f.degrade.toUpperCase() : null,
      angle: nombre(f.angle, 0, 360, 180),
      image: f.image ? lireImage(f.image) : null,
      voile: { couleur: couleur(v.couleur, "#000000"), opacite: nombre(v.opacite, 0, 0.9, 0) },
    },
    calques: (Array.isArray(d.calques) ? d.calques : [])
      .slice(0, 60)
      .map(lireCalque)
      .filter((c): c is Calque => c !== null),
  };
}

/** Document à enregistrer comme modèle : les photos importées depuis l'appareil ne sont pas gardées. */
export function documentPourModele(doc: DocumentVisuel): DocumentVisuel {
  const garder = (i: ImageVisuel): ImageVisuel => (i.source && /^https:\/\//.test(i.source) ? i : { ...i, source: null });
  return {
    ...doc,
    fond: { ...doc.fond, image: doc.fond.image ? garder(doc.fond.image) : null },
    calques: doc.calques.map((c) => (c.type === "image" ? { ...c, image: garder(c.image) } : c)),
  };
}

/* ================================================================== */
/* Comptes Instagram                                                   */
/* ================================================================== */

/** « @Lea.Nails », « instagram.com/lea.nails/ » → « Lea.Nails » ; caractères interdits retirés. */
export function nettoyerPseudo(saisie: string): string {
  const brut = saisie.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@+/, "").replace(/[/?#].*$/, "");
  return brut.replace(/[^A-Za-z0-9._]/g, "").slice(0, 30);
}

export const pseudoValide = (v: string) => /^[A-Za-z0-9._]{1,30}$/.test(v);

/** Compte affiché par un calque @ (vide : rien à afficher). */
export function compteDuPseudo(c: Pick<CalquePseudo, "source" | "valeur">, donnees: Pick<DonneesVisuel, "instagramAtelier" | "instagramCliente">): string {
  const v = c.source === "atelier" ? donnees.instagramAtelier : c.source === "cliente" ? donnees.instagramCliente : c.valeur;
  return nettoyerPseudo(v ?? "");
}

/** Texte d'un calque @ : préfixe et compte ; en attendant un compte, un exemple discret. */
export function texteDuPseudo(c: CalquePseudo, donnees: Pick<DonneesVisuel, "instagramAtelier" | "instagramCliente">): { texte: string; exemple: boolean } {
  const compte = compteDuPseudo(c, donnees);
  if (compte) return { texte: `${c.prefixe}@${compte}`, exemple: false };
  return { texte: `${c.prefixe}@${c.source === "cliente" ? "sa.cliente" : "votre.compte"}`, exemple: true };
}

/* ================================================================== */
/* Mise en page (sans navigateur : la mesure du texte est fournie)     */
/* ================================================================== */

/** Largeur d'un texte dans une police CSS (« 600 48px Fraunces »). Navigateur : ctx.measureText. */
export type Mesureur = (texte: string, police: string) => number;

export function policeCss(police: string, taille: number, graisse = 500, italique = false) {
  return `${italique ? "italic " : ""}${graisse} ${Math.round(taille * 100) / 100}px ${policeStudio(police).famille}`;
}

const largeurTexte = (mesurer: Mesureur, texte: string, police: string, espacement: number) =>
  mesurer(texte, police) + Math.max(0, texte.length - 1) * espacement;

/** Coupe un texte en lignes qui tiennent dans la largeur (un mot trop long reste entier). */
export function couperLignes(texte: string, largeurMax: number, mesurer: Mesureur, police: string, espacement = 0): string[] {
  const lignes: string[] = [];
  for (const paragraphe of texte.split("\n")) {
    const mots = paragraphe.split(/ +/).filter((m, _i, t) => m !== "" || t.length === 1);
    let ligne = "";
    for (const mot of mots) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (ligne && largeurTexte(mesurer, essai, police, espacement) > largeurMax) {
        lignes.push(ligne);
        ligne = mot;
      } else ligne = essai;
    }
    lignes.push(ligne);
  }
  return lignes;
}

export type MiseEnPageTexte = { lignes: Array<{ texte: string; largeur: number }>; police: string; hauteurLigne: number; hauteur: number };

export function mettreEnPageTexte(texte: string, style: StyleTexte, largeur: number, mesurer: Mesureur): MiseEnPageTexte {
  const police = policeCss(style.police, style.taille, style.graisse, style.italique);
  const contenu = style.majuscules ? texte.toLocaleUpperCase("fr-FR") : texte;
  const marge = style.fond ? style.fond.marge : 0;
  const lignes = couperLignes(contenu, Math.max(10, largeur - 2 * marge), mesurer, police, style.espacement).map((t) => ({
    texte: t,
    largeur: largeurTexte(mesurer, t, police, style.espacement),
  }));
  const hauteurLigne = style.taille * style.interligne;
  return { lignes, police, hauteurLigne, hauteur: lignes.length * hauteurLigne + 2 * marge };
}

/**
 * Prestations de la carte, dans l'ordre choisi (toutes si aucun choix).
 * Avec les catégories affichées, chaque catégorie est regroupée (à la place de sa première prestation).
 */
export function prestationsDeLaCarte(carte: StyleCarte, toutes: PrestationCarte[]): PrestationCarte[] {
  const parId = new Map(toutes.map((p) => [p.id, p]));
  const liste = carte.prestations.length === 0 ? toutes : carte.prestations.map((id) => parId.get(id)).filter((p): p is PrestationCarte => !!p);
  if (!carte.categories) return liste;
  const ordre = [...new Set(liste.map((p) => p.categorie))];
  return ordre.flatMap((c) => liste.filter((p) => p.categorie === c));
}

export type ElementCarte =
  | { type: "categorie"; texte: string; y: number; taille: number }
  | { type: "prestation"; nom: string[]; prix: string; detail: string | null; y: number; taille: number; hauteur: number };

export type MiseEnPageCarte = { elements: ElementCarte[]; hauteur: number; taille: number; /** Le texte a dû rétrécir. */ reduite: boolean; /** Même au plus petit, tout ne tient pas. */ deborde: boolean };

const TAILLE_MIN_CARTE = 20;

function poserCarte(carte: StyleCarte, prestations: PrestationCarte[], largeur: number, taille: number, mesurer: Mesureur) {
  const elements: ElementCarte[] = [];
  const policeNom = policeCss(carte.police, taille, 600);
  const policePrix = policeCss(carte.policePrix, taille, 600);
  const tailleDetail = taille * 0.62;
  let y = 0;
  let categorie: string | null = null;
  for (const p of prestations) {
    if (carte.categories && p.categorie && p.categorie !== categorie) {
      if (elements.length > 0) y += taille * 0.6;
      elements.push({ type: "categorie", texte: p.categorie.toLocaleUpperCase("fr-FR"), y, taille: taille * 0.55 });
      y += taille * 0.55 * 1.9;
    }
    categorie = p.categorie;
    const prix = formatPrix(p.prixCentimes);
    const place = carte.align === "centre" ? largeur : largeur - largeurTexte(mesurer, prix, policePrix, 0) - taille * 1.2;
    const nom = couperLignes(p.nom, Math.max(40, place), mesurer, policeNom);
    const morceaux = [carte.durees && p.dureeMinutes > 0 ? formatDuree(p.dureeMinutes) : null, carte.descriptions && p.description ? p.description : null].filter(Boolean);
    const detail = morceaux.length ? morceaux.join(" · ") : null;
    const hauteur = nom.length * taille * 1.18 + (carte.align === "centre" ? taille * 1.2 : 0) + (detail ? tailleDetail * 1.45 : 0);
    elements.push({ type: "prestation", nom, prix, detail, y, taille, hauteur });
    y += hauteur + taille * carte.espacement;
  }
  return { elements, hauteur: Math.max(0, y - taille * carte.espacement) };
}

/** Carte des prestations ; trop longue, elle rétrécit jusqu'à tenir dans sa hauteur maximale. */
export function mettreEnPageCarte(carte: StyleCarte, prestations: PrestationCarte[], largeur: number, mesurer: Mesureur): MiseEnPageCarte {
  let taille = carte.taille;
  let pose = poserCarte(carte, prestations, largeur, taille, mesurer);
  if (pose.hauteur <= carte.hauteurMax) return { ...pose, taille, reduite: false, deborde: false };
  // Plus grande taille qui tient (recherche par dichotomie).
  let bas = TAILLE_MIN_CARTE;
  let haut = carte.taille;
  for (let i = 0; i < 14; i++) {
    const milieu = (bas + haut) / 2;
    if (poserCarte(carte, prestations, largeur, milieu, mesurer).hauteur <= carte.hauteurMax) bas = milieu;
    else haut = milieu;
  }
  taille = Math.floor(bas * 10) / 10;
  pose = poserCarte(carte, prestations, largeur, taille, mesurer);
  return { ...pose, taille, reduite: true, deborde: pose.hauteur > carte.hauteurMax };
}

/* ================================================================== */
/* Boîtes, sélection, aimantation                                      */
/* ================================================================== */

export type Boite = { x: number; y: number; largeur: number; hauteur: number; rotation: number };

const ICONE = 0.9;

export function boiteDuCalque(c: Calque, donnees: DonneesVisuel, mesurer: Mesureur): Boite {
  const b = { x: c.x, y: c.y, largeur: c.largeur, rotation: c.rotation };
  switch (c.type) {
    case "texte":
      return { ...b, hauteur: mettreEnPageTexte(c.texte || " ", c.style, c.largeur, mesurer).hauteur };
    case "pseudo": {
      const decalage = c.icone ? c.style.taille * (ICONE + 0.35) : 0;
      return { ...b, hauteur: mettreEnPageTexte(texteDuPseudo(c, donnees).texte, c.style, c.largeur - decalage, mesurer).hauteur };
    }
    case "carte":
      return { ...b, hauteur: Math.max(c.carte.taille, mettreEnPageCarte(c.carte, prestationsDeLaCarte(c.carte, donnees.prestations), c.largeur, mesurer).hauteur) };
    case "image":
    case "forme":
      return { ...b, hauteur: c.hauteur };
  }
}

/** Le point (coordonnées du visuel) est-il dans la boîte, rotation comprise ? */
export function dansBoite(px: number, py: number, b: Boite, tolerance = 0) {
  const cx = b.x + b.largeur / 2;
  const cy = b.y + b.hauteur / 2;
  const a = (-b.rotation * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= b.largeur / 2 + tolerance && Math.abs(ly) <= b.hauteur / 2 + tolerance;
}

/** Calque visible et déverrouillé le plus haut sous le point. */
export function calqueSous(px: number, py: number, doc: DocumentVisuel, boites: Map<string, Boite>, tolerance = 0): Calque | null {
  for (let i = doc.calques.length - 1; i >= 0; i--) {
    const c = doc.calques[i];
    const b = boites.get(c.id);
    if (!c.masque && !c.verrouille && b && dansBoite(px, py, b, tolerance)) return c;
  }
  return null;
}

/**
 * Aimante un calque déplacé sur les repères du visuel (bords à 80 px, centre) et des autres calques.
 * Renvoie la position retenue et les repères à dessiner.
 */
export function aimanter(
  x: number,
  y: number,
  largeur: number,
  hauteur: number,
  format: FormatVisuel,
  autres: Boite[],
  seuil = 14,
): { x: number; y: number; reperes: Array<{ axe: "x" | "y"; position: number }> } {
  const { largeur: W, hauteur: H } = FORMATS[format];
  const cibleX = [W / 2, 80, W - 80, ...autres.flatMap((b) => [b.x, b.x + b.largeur / 2, b.x + b.largeur])];
  const cibleY = [H / 2, 80, H - 80, ...autres.flatMap((b) => [b.y, b.y + b.hauteur / 2, b.y + b.hauteur])];
  const reperes: Array<{ axe: "x" | "y"; position: number }> = [];

  const caler = (debut: number, taille: number, cibles: number[], axe: "x" | "y") => {
    let meilleur: { ecart: number; position: number; repere: number } | null = null;
    for (const point of [debut, debut + taille / 2, debut + taille]) {
      for (const c of cibles) {
        const ecart = Math.abs(point - c);
        if (ecart <= seuil && (!meilleur || ecart < meilleur.ecart)) meilleur = { ecart, position: debut + (c - point), repere: c };
      }
    }
    if (!meilleur) return debut;
    reperes.push({ axe, position: meilleur.repere });
    return meilleur.position;
  };
  return { x: caler(x, largeur, cibleX, "x"), y: caler(y, hauteur, cibleY, "y"), reperes };
}

/* ================================================================== */
/* Retouches                                                           */
/* ================================================================== */

export function majCalque(doc: DocumentVisuel, id: string, modif: Partial<Calque>): DocumentVisuel {
  return { ...doc, calques: doc.calques.map((c) => (c.id === id ? ({ ...c, ...modif } as Calque) : c)) };
}

export function ajouterCalque(doc: DocumentVisuel, calque: Calque): DocumentVisuel {
  return { ...doc, calques: [...doc.calques, calque] };
}

export function supprimerCalque(doc: DocumentVisuel, id: string): DocumentVisuel {
  return { ...doc, calques: doc.calques.filter((c) => c.id !== id) };
}

export function dupliquerCalque(doc: DocumentVisuel, id: string): { doc: DocumentVisuel; id: string } {
  const i = doc.calques.findIndex((c) => c.id === id);
  if (i < 0) return { doc, id };
  const copie = { ...structuredClone(doc.calques[i]), id: nouvelId(), role: null, x: doc.calques[i].x + 30, y: doc.calques[i].y + 30 } as Calque;
  const calques = [...doc.calques];
  calques.splice(i + 1, 0, copie);
  return { doc: { ...doc, calques }, id: copie.id };
}

/** Monte (+1) ou descend (-1) un calque d'un cran ; « premier plan » / « arrière-plan » avec ±Infinity. */
export function deplacerDansLaPile(doc: DocumentVisuel, id: string, sens: number): DocumentVisuel {
  const i = doc.calques.findIndex((c) => c.id === id);
  if (i < 0) return doc;
  const cible = Math.max(0, Math.min(doc.calques.length - 1, sens === Infinity ? doc.calques.length - 1 : sens === -Infinity ? 0 : i + sens));
  if (cible === i) return doc;
  const calques = [...doc.calques];
  const [c] = calques.splice(i, 1);
  calques.splice(cible, 0, c);
  return { ...doc, calques };
}

/** Changement de format : chaque calque garde sa place relative (centré verticalement sur la même proportion). */
export function changerFormat(doc: DocumentVisuel, format: FormatVisuel): DocumentVisuel {
  const avant = FORMATS[doc.format].hauteur;
  const apres = FORMATS[format].hauteur;
  if (avant === apres) return { ...doc, format };
  const k = apres / avant;
  return {
    ...doc,
    format,
    calques: doc.calques.map((c) => {
      const hauteur = c.type === "image" || c.type === "forme" ? c.hauteur : 0;
      const centre = (c.y + hauteur / 2) * k;
      const suite = { ...c, y: centre - hauteur / 2 } as Calque;
      return suite.type === "carte" ? { ...suite, carte: { ...suite.carte, hauteurMax: suite.carte.hauteurMax * k } } : suite;
    }),
  };
}

export const NOMS_CALQUES: Record<TypeCalque, string> = { texte: "Texte", pseudo: "Compte Instagram", carte: "Liste des prestations", image: "Photo", forme: "Forme" };

/** Nom d'un calque dans la liste : son texte, son compte, ou son type. */
export function nomDuCalque(c: Calque, donnees: DonneesVisuel): string {
  if (c.type === "texte") return c.texte.trim().split("\n")[0].slice(0, 40) || "Texte vide";
  if (c.type === "pseudo") return texteDuPseudo(c, donnees).texte;
  if (c.role === "photo2") return "Seconde photo";
  return NOMS_CALQUES[c.type];
}

/** Un emplacement photo visible attend encore sa photo. */
export function photosManquantes(doc: DocumentVisuel): boolean {
  if (doc.fond.image && !doc.fond.image.source) return true;
  return doc.calques.some((c) => c.type === "image" && !c.masque && !c.image.source);
}

/** Comptes @ affichés mais encore vides (ils ne figureront pas sur l'image). */
export function pseudosVides(doc: DocumentVisuel, donnees: Pick<DonneesVisuel, "instagramAtelier" | "instagramCliente">): CalquePseudo[] {
  return doc.calques.filter((c): c is CalquePseudo => c.type === "pseudo" && !c.masque && !compteDuPseudo(c, donnees));
}

/** Documents identiques (pour savoir si des retouches seraient perdues). */
export const memeDocument = (a: DocumentVisuel, b: DocumentVisuel) => JSON.stringify(a) === JSON.stringify(b);

/** Nom du fichier exporté : « prestia-carte-2026-11-24.jpg ». */
export function nomFichier(type: TypeVisuel, maintenant = new Date()) {
  const jour = `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, "0")}-${String(maintenant.getDate()).padStart(2, "0")}`;
  return `prestia-${type === "carte" ? "carte" : "photo"}-${jour}.jpg`;
}
