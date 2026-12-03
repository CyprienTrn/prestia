import {
  FORMATS,
  VERSION_STUDIO,
  calqueCarte,
  calqueForme,
  calqueImage,
  calquePseudo,
  calqueTexte,
  estCouleur,
  fondUni,
  imageVide,
  type Calque,
  type DocumentVisuel,
  type FormatVisuel,
  type StyleTexte,
  type TypeVisuel,
} from "@/lib/studio";

/**
 * Modèles prêts à l'emploi du Studio et réglages du mode rapide.
 * Chaque modèle fabrique un document complet à partir de quelques réglages (textes, photo, couleurs) :
 * le mode rapide ne règle que ceux-là ; le mode libre part du document obtenu et permet tout.
 */

/* ================================================================== */
/* Palettes                                                            */
/* ================================================================== */

export type Palette = { id: string; nom: string; fond: string; texte: string; doux: string; accent: string; sombre: boolean };

export const PALETTES: Palette[] = [
  { id: "prune", nom: "Prune", fond: "#FBF7F4", texte: "#2A1A24", doux: "#6B5761", accent: "#7A2E4D", sombre: false },
  { id: "poudre", nom: "Poudré", fond: "#F7E8EA", texte: "#3A2229", doux: "#7D5D66", accent: "#B4456B", sombre: false },
  { id: "sauge", nom: "Sauge", fond: "#EEF2EC", texte: "#22302A", doux: "#5E6E64", accent: "#47735C", sombre: false },
  { id: "sable", nom: "Sable", fond: "#F4ECDF", texte: "#3A2A1E", doux: "#7A6656", accent: "#B0683F", sombre: false },
  { id: "noir", nom: "Noir et blanc", fond: "#FFFFFF", texte: "#111111", doux: "#666666", accent: "#111111", sombre: false },
  { id: "nuit", nom: "Nuit dorée", fond: "#1C1519", texte: "#F6EEF1", doux: "#BDAEB4", accent: "#D4AF7A", sombre: true },
];

/** Palette choisie ; « atelier » : la couleur de l'atelier sur fond crème. */
export function paletteDe(id: string, teinteAtelier: string): Palette {
  if (id === "atelier") return { ...PALETTES[0], id, nom: "Ma couleur", accent: estCouleur(teinteAtelier) ? teinteAtelier : PALETTES[0].accent };
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

/* ================================================================== */
/* Réglages du mode rapide                                             */
/* ================================================================== */

export type ReglagesRapides = {
  modele: string;
  format: FormatVisuel;
  palette: string;
  titre: string;
  sousTitre: string;
  legende: string;
  photo: string | null;
  photo2: string | null;
  /** Prestations de la carte, dans l'ordre ; vide : toutes. */
  prestations: string[];
  atelier: boolean;
  cliente: boolean;
};

export function reglagesParDefaut(type: TypeVisuel, nomAtelier: string, photo: string | null = null): ReglagesRapides {
  return {
    modele: type === "carte" ? "elegante" : "polaroid",
    format: "post",
    palette: "atelier",
    titre: nomAtelier,
    sousTitre: type === "carte" ? "Carte des prestations" : "",
    legende: "",
    photo,
    photo2: null,
    prestations: [],
    atelier: true,
    cliente: type === "photo",
  };
}

type Contexte = { r: ReglagesRapides; p: Palette; W: number; H: number; story: boolean };

export type ModeleStudio = {
  id: string;
  type: TypeVisuel;
  nom: string;
  description: string;
  /** Le modèle a besoin d'une photo (de fond ou dans un cadre). */
  photo: boolean;
  /** Seconde photo (avant / après). */
  photo2?: boolean;
  creer: (c: Contexte) => { fond: DocumentVisuel["fond"]; calques: Calque[] };
};

const style = (modif: Partial<StyleTexte>): Partial<StyleTexte> => modif;
const masquer = <T extends Calque>(c: T, masque: boolean): T => ({ ...c, masque });

/** Les deux @ (atelier, cliente), positionnés par chaque modèle. */
function pseudos(c: Contexte, atelier: Partial<Calque> & { style?: Partial<StyleTexte> }, cliente?: Partial<Calque> & { style?: Partial<StyleTexte> }) {
  const { r, W } = c;
  const a = calquePseudo("atelier", 140, 0, W - 280, { ...style({ taille: 32, couleur: c.p.doux }), ...atelier.style }, "pseudoAtelier");
  const liste: Calque[] = [masquer({ ...a, ...atelier, style: a.style } as Calque, !r.atelier)];
  if (cliente) {
    const b = calquePseudo("cliente", 140, 0, W - 280, { ...style({ taille: 30, couleur: c.p.doux }), ...cliente.style }, "pseudoCliente");
    liste.push(masquer({ ...b, ...cliente, style: b.style } as Calque, !r.cliente));
  }
  return liste;
}

const pastille = (couleur: string, opacite = 0.92) => ({ couleur, opacite, marge: 20, rayon: 999 });

/* ================================================================== */
/* Cartes des prestations                                              */
/* ================================================================== */

/** En-tête commun : petit sur-titre, grand titre, filet. Renvoie la hauteur occupée. */
function enTeteCentre(c: Contexte, haut: number, titre: Partial<StyleTexte>, couleurFilet: string): { calques: Calque[]; bas: number } {
  const { r, p, W } = c;
  const sur = masquer(
    calqueTexte(r.sousTitre, 90, haut, W - 180, { police: "dmsans", taille: 26, graisse: 700, majuscules: true, espacement: 6, couleur: p.accent }, "sousTitre"),
    !r.sousTitre.trim(),
  );
  const t = calqueTexte(r.titre, 80, haut + 52, W - 160, { police: "fraunces", taille: 84, graisse: 600, couleur: p.texte, interligne: 1.05, ...titre }, "titre");
  const filet = calqueForme(W / 2 - 50, haut + 190, 100, 4, couleurFilet, { rayon: 2 });
  return { calques: [sur, t, filet], bas: haut + 240 };
}

const MODELES_CARTE: ModeleStudio[] = [
  {
    id: "elegante",
    type: "carte",
    nom: "Élégante",
    description: "Titre en serif, prix alignés.",
    photo: false,
    creer: (c) => {
      const { p, W, H } = c;
      const tete = enTeteCentre(c, c.story ? 220 : 110, {}, p.accent);
      const bas = c.story ? 300 : 170;
      return {
        fond: fondUni(p.fond),
        calques: [
          ...tete.calques,
          calqueCarte(110, tete.bas, W - 220, { couleur: p.texte, couleurPrix: p.accent, couleurDetail: p.doux, police: "dmsans", hauteurMax: H - tete.bas - bas, prestations: c.r.prestations }),
          ...pseudos(c, { y: H - bas + 60 }),
        ],
      };
    },
  },
  {
    id: "photo",
    type: "carte",
    nom: "Sur une photo",
    description: "Votre plus belle pose en fond.",
    photo: true,
    creer: (c) => {
      const { r, W, H } = c;
      const blanc = { ...c.p, texte: "#FFFFFF", doux: "#F1E6EA", accent: "#FFFFFF" };
      const cc = { ...c, p: blanc };
      const tete = enTeteCentre(cc, c.story ? 220 : 110, { ombre: true }, "#FFFFFF");
      const bas = c.story ? 300 : 170;
      return {
        fond: fondUni("#2A1A24", imageVide(r.photo), { couleur: "#140C10", opacite: 0.58 }),
        calques: [
          ...tete.calques,
          calqueCarte(110, tete.bas, W - 220, { couleur: "#FFFFFF", couleurPrix: "#FFFFFF", couleurDetail: "#E8DCE0", hauteurMax: H - tete.bas - bas, prestations: r.prestations }),
          ...pseudos(cc, { y: H - bas + 60, style: { couleur: "#FFFFFF" } }),
        ],
      };
    },
  },
  {
    id: "minimal",
    type: "carte",
    nom: "Minimal",
    description: "Lignes nettes, tout à gauche.",
    photo: false,
    creer: (c) => {
      const { r, p, W, H } = c;
      const haut = c.story ? 220 : 110;
      return {
        fond: fondUni(p.fond),
        calques: [
          calqueTexte(r.titre, 90, haut, W - 180, { police: "dmsans", taille: 70, graisse: 700, majuscules: true, espacement: 2, couleur: p.texte, align: "gauche", interligne: 1 }, "titre"),
          masquer(calqueTexte(r.sousTitre, 90, haut + 92, W - 180, { police: "dmsans", taille: 30, graisse: 500, couleur: p.doux, align: "gauche" }, "sousTitre"), !r.sousTitre.trim()),
          calqueForme(90, haut + 160, W - 180, 3, p.texte),
          calqueCarte(90, haut + 210, W - 180, { couleur: p.texte, couleurPrix: p.texte, couleurDetail: p.doux, separateur: "ligne", hauteurMax: H - haut - 210 - (c.story ? 260 : 150), prestations: r.prestations }),
          ...pseudos(c, { x: 90, y: H - (c.story ? 200 : 110), largeur: W - 180, style: { align: "gauche", couleur: p.texte, graisse: 600 } }),
        ],
      };
    },
  },
  {
    id: "petale",
    type: "carte",
    nom: "Pétale",
    description: "Centrée, écriture manuscrite.",
    photo: false,
    creer: (c) => {
      const { r, p, W, H } = c;
      const haut = c.story ? 220 : 100;
      return {
        fond: fondUni(p.fond),
        calques: [
          calqueTexte(r.titre, 60, haut, W - 120, { police: "allura", taille: 120, graisse: 400, couleur: p.accent, interligne: 1 }, "titre"),
          masquer(calqueTexte(r.sousTitre, 90, haut + 140, W - 180, { police: "cormorant", taille: 40, graisse: 500, italique: true, couleur: p.doux }, "sousTitre"), !r.sousTitre.trim()),
          calqueCarte(140, haut + 230, W - 280, {
            align: "centre",
            separateur: "aucun",
            police: "cormorant",
            policePrix: "dmsans",
            taille: 42,
            espacement: 0.9,
            couleur: p.texte,
            couleurPrix: p.accent,
            couleurDetail: p.doux,
            hauteurMax: H - haut - 230 - (c.story ? 280 : 160),
            prestations: r.prestations,
          }),
          ...pseudos(c, { y: H - (c.story ? 210 : 110), style: { couleur: p.accent } }),
        ],
      };
    },
  },
  {
    id: "polaroid",
    type: "carte",
    nom: "Photo et liste",
    description: "Une photo en haut, la carte dessous.",
    photo: true,
    creer: (c) => {
      const { r, p, W, H } = c;
      const hPhoto = Math.round(H * (c.story ? 0.36 : 0.3));
      return {
        fond: fondUni(p.fond),
        calques: [
          { ...calqueImage(r.photo, 70, 70, W - 140, hPhoto, { forme: "arrondi" }), role: "photo" },
          calqueTexte(r.titre, 90, 70 + hPhoto + 50, W - 180, { police: "fraunces", taille: 64, graisse: 600, couleur: p.texte, align: "gauche", interligne: 1.05 }, "titre"),
          masquer(calqueTexte(r.sousTitre, 90, 70 + hPhoto + 130, W - 180, { police: "dmsans", taille: 26, graisse: 700, majuscules: true, espacement: 5, couleur: p.accent, align: "gauche" }, "sousTitre"), !r.sousTitre.trim()),
          calqueCarte(90, 70 + hPhoto + 190, W - 180, { couleur: p.texte, couleurPrix: p.accent, couleurDetail: p.doux, hauteurMax: H - hPhoto - 260 - (c.story ? 220 : 130), prestations: r.prestations }),
          ...pseudos(c, { x: 90, y: H - (c.story ? 170 : 95), largeur: W - 180, style: { align: "droite" } }),
        ],
      };
    },
  },
  {
    id: "cadre",
    type: "carte",
    nom: "Encadrée",
    description: "Un double filet, comme un menu.",
    photo: false,
    creer: (c) => {
      const { p, W, H } = c;
      const tete = enTeteCentre(c, c.story ? 220 : 130, { police: "playfair", taille: 76 }, p.accent);
      const bas = c.story ? 300 : 190;
      return {
        fond: fondUni(p.fond),
        calques: [
          calqueForme(40, 40, W - 80, H - 80, p.accent, { contour: 3, rayon: 0 }),
          calqueForme(56, 56, W - 112, H - 112, p.accent, { contour: 1, rayon: 0 }),
          ...tete.calques,
          calqueCarte(150, tete.bas, W - 300, { align: "centre", separateur: "aucun", police: "playfair", couleur: p.texte, couleurPrix: p.accent, couleurDetail: p.doux, hauteurMax: H - tete.bas - bas, prestations: c.r.prestations }),
          ...pseudos(c, { y: H - bas + 70 }),
        ],
      };
    },
  },
];

/* ================================================================== */
/* Photos d'une pose                                                   */
/* ================================================================== */

const MODELES_PHOTO: ModeleStudio[] = [
  {
    id: "polaroid",
    type: "photo",
    nom: "Polaroïd",
    description: "Bordure blanche, légende manuscrite.",
    photo: true,
    creer: (c) => {
      const { r, p, W, H } = c;
      const hPhoto = Math.round(Math.min(H * 0.62, 1080));
      const haut = Math.round((H - hPhoto - 260) / 2);
      return {
        fond: fondUni(p.fond),
        calques: [
          { ...calqueImage(r.photo, 120, haut, W - 240, hPhoto, { bordure: { couleur: "#FFFFFF", epaisseur: 26 }, ombre: true }), rotation: -2 },
          masquer(calqueTexte(r.legende, 80, haut + hPhoto + 50, W - 160, { police: "allura", taille: 78, graisse: 400, couleur: p.accent }, "legende"), !r.legende.trim()),
          ...pseudos(c, { y: haut + hPhoto + 160 }, { y: haut + hPhoto + 206, style: { taille: 28 } }),
        ],
      };
    },
  },
  {
    id: "plein",
    type: "photo",
    nom: "Plein cadre",
    description: "La photo seule, votre @ en pastille.",
    photo: true,
    creer: (c) => {
      const { r, W, H } = c;
      return {
        fond: fondUni("#2A1A24", imageVide(r.photo)),
        calques: [
          masquer(
            calqueTexte(r.legende, 80, c.story ? 180 : 80, W - 160, { police: "dmsans", taille: 36, graisse: 600, couleur: "#2A1A24", fond: pastille("#FFFFFF") }, "legende"),
            !r.legende.trim(),
          ),
          ...pseudos(
            c,
            { y: H - (c.story ? 330 : 190), x: 240, largeur: W - 480, style: { couleur: "#2A1A24", graisse: 600, fond: pastille("#FFFFFF") } },
            { y: H - (c.story ? 230 : 110), x: 290, largeur: W - 580, style: { taille: 26, couleur: "#FFFFFF", ombre: true } },
          ),
        ],
      };
    },
  },
  {
    id: "bandeau",
    type: "photo",
    nom: "Bandeau",
    description: "Une bande de couleur sous la photo.",
    photo: true,
    creer: (c) => {
      const { r, p, W, H } = c;
      const bande = c.story ? 380 : 270;
      const surTeinte = p.sombre ? p.fond : "#FFFFFF";
      return {
        fond: fondUni(p.accent),
        calques: [
          { ...calqueImage(r.photo, 0, 0, W, H - bande), role: "photo" },
          calqueTexte(r.legende || r.titre, 70, H - bande + 50, W - 140, { police: "fraunces", taille: 56, graisse: 600, couleur: surTeinte, align: "gauche", interligne: 1.05 }, "legende"),
          ...pseudos(
            c,
            { x: 70, y: H - 105 - (c.story ? 90 : 0), largeur: (W - 140) / 2, style: { align: "gauche", couleur: surTeinte, taille: 30 } },
            { x: W / 2, y: H - 105 - (c.story ? 90 : 0), largeur: (W - 140) / 2, style: { align: "droite", couleur: surTeinte, taille: 30 } },
          ),
        ],
      };
    },
  },
  {
    id: "magazine",
    type: "photo",
    nom: "Magazine",
    description: "Un grand titre posé sur la photo.",
    photo: true,
    creer: (c) => {
      const { r, W, H } = c;
      return {
        fond: fondUni("#2A1A24", imageVide(r.photo), { couleur: "#000000", opacite: 0.22 }),
        calques: [
          calqueTexte(r.legende || r.titre, 70, c.story ? 200 : 90, W - 140, { police: "bodoni", taille: 110, graisse: 600, couleur: "#FFFFFF", align: "gauche", interligne: 0.98, ombre: true }, "legende"),
          ...pseudos(
            c,
            { x: 70, y: H - (c.story ? 260 : 150), largeur: W - 140, style: { align: "gauche", couleur: "#FFFFFF", graisse: 600, ombre: true, taille: 34 } },
            { x: 70, y: H - (c.story ? 210 : 100), largeur: W - 140, style: { align: "gauche", couleur: "#FFFFFF", ombre: true, taille: 28 } },
          ),
        ],
      };
    },
  },
  {
    id: "arche",
    type: "photo",
    nom: "Arche",
    description: "La photo dans une arche.",
    photo: true,
    creer: (c) => {
      const { r, p, W, H } = c;
      const hPhoto = Math.round(H * (c.story ? 0.56 : 0.6));
      const largeur = Math.round(Math.min(W - 280, hPhoto * 0.78));
      const haut = Math.round((H - hPhoto - 240) / 2);
      return {
        fond: fondUni(p.fond),
        calques: [
          calqueImage(r.photo, (W - largeur) / 2, haut, largeur, hPhoto, { forme: "arche" }),
          masquer(calqueTexte(r.legende, 80, haut + hPhoto + 46, W - 160, { police: "cormorant", taille: 60, graisse: 600, italique: true, couleur: p.texte }, "legende"), !r.legende.trim()),
          ...pseudos(c, { y: haut + hPhoto + 140, style: { couleur: p.accent, graisse: 600 } }, { y: haut + hPhoto + 186, style: { taille: 28 } }),
        ],
      };
    },
  },
  {
    id: "duo",
    type: "photo",
    nom: "Avant / après",
    description: "Deux photos côte à côte.",
    photo: true,
    photo2: true,
    creer: (c) => {
      const { r, p, W, H } = c;
      const etiquette = (texte: string, x: number, y: number, largeur: number) =>
        calqueTexte(texte, x, y, largeur, { police: "dmsans", taille: 28, graisse: 700, majuscules: true, espacement: 3, couleur: p.texte, fond: pastille("#FFFFFF", 0.9) });
      const marge = 40;
      const haut = c.story ? 260 : 150;
      const zone = H - haut - (c.story ? 330 : 200);
      const cadres = c.story
        ? [
            { x: marge, y: haut, l: W - 2 * marge, h: zone / 2 - 12 },
            { x: marge, y: haut + zone / 2 + 12, l: W - 2 * marge, h: zone / 2 - 12 },
          ]
        : [
            { x: marge, y: haut, l: (W - 3 * marge) / 2, h: zone },
            { x: W / 2 + marge / 2, y: haut, l: (W - 3 * marge) / 2, h: zone },
          ];
      return {
        fond: fondUni(p.fond),
        calques: [
          masquer(calqueTexte(r.legende || r.titre, 60, c.story ? 120 : 50, W - 120, { police: "fraunces", taille: 56, graisse: 600, couleur: p.texte }, "legende"), !(r.legende || r.titre).trim()),
          { ...calqueImage(r.photo, cadres[0].x, cadres[0].y, cadres[0].l, cadres[0].h, { forme: "arrondi" }), role: "photo" },
          { ...calqueImage(r.photo2, cadres[1].x, cadres[1].y, cadres[1].l, cadres[1].h, { forme: "arrondi" }), role: "photo2" },
          etiquette("Avant", cadres[0].x + 24, cadres[0].y + 24, 200),
          etiquette("Après", cadres[1].x + 24, cadres[1].y + 24, 200),
          ...pseudos(c, { y: H - (c.story ? 230 : 120), style: { couleur: p.accent, graisse: 600 } }, { y: H - (c.story ? 180 : 74), style: { taille: 28 } }),
        ],
      };
    },
  },
];

export const MODELES: ModeleStudio[] = [...MODELES_CARTE, ...MODELES_PHOTO];
export const modelesDu = (type: TypeVisuel) => MODELES.filter((m) => m.type === type);
export const modeleDe = (type: TypeVisuel, id: string) => modelesDu(type).find((m) => m.id === id) ?? modelesDu(type)[0];

/** Le document du mode rapide : le modèle choisi, rempli avec les réglages. */
export function creerDocument(type: TypeVisuel, r: ReglagesRapides, teinteAtelier: string): DocumentVisuel {
  const { largeur: W, hauteur: H } = FORMATS[r.format];
  const modele = modeleDe(type, r.modele);
  const { fond, calques } = modele.creer({ r, p: paletteDe(r.palette, teinteAtelier), W, H, story: r.format === "story" });
  return { version: VERSION_STUDIO, type, format: r.format, fond, calques };
}
