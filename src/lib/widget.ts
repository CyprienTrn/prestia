import { couleurTexte } from "@/lib/fideliteService";
import {
  ARRONDIS,
  FONDS,
  FORMES_BOUTONS,
  POLICES,
  POLICES_TEXTE,
  arrondisDe,
  formeBoutonsDe,
  policeDe,
  policeTexteDe,
  type Arrondis,
  type Fond,
  type FormeBoutons,
  type Ombres,
  type Police,
  type PoliceTexte,
  type StyleSignature,
} from "@/lib/pageSignature";

/**
 * Widget de réservation : le parcours de réservation de Prestia, affiché sur le site du professionnel.
 * Ce fichier ne dépend d'aucune interface : réglages, lecture sûre, thème, modèles, codes à copier.
 */

/* ================================================================== */
/* Réglages                                                            */
/* ================================================================== */

export const VERSION_WIDGET = 1;

/** Intégré dans la page, bouton qui ouvre une fenêtre, ou bouton flottant dans un coin de l'écran. */
export type ModeWidget = "integre" | "bouton" | "flottant";
export type PositionFlottant = "droite" | "gauche";
export type TailleBouton = "normal" | "grand";
export type Theme = "clair" | "sombre";
export type FondWidget = Fond | "transparent" | "nuit" | "ardoise" | "cacao" | "foret";
export type CadreWidget = "aucun" | "bordure" | "ombre";
export type Espacement = "serre" | "normal" | "large";
export type LargeurWidget = "etroite" | "moyenne" | "large" | "pleine";

export type IntegrationWidget = {
  mode: ModeWidget;
  texteBouton: string;
  position: PositionFlottant;
  tailleBouton: TailleBouton;
  iconeBouton: boolean;
};

export type ContenuWidget = {
  /** Grand titre (« Réserver »). */
  titre: string;
  /** Sous le titre ; vide : le nom de l'atelier. */
  sousTitre: string;
  enTete: boolean;
  etapes: boolean;
  /** Récapitulatif à côté du parcours sur les écrans larges. */
  recapitulatif: boolean;
  /** Prestations proposées ; vide : toutes celles réservables en ligne. */
  prestations: string[];
  /** Prestation déjà choisie à l'ouverture. */
  prestationDepart: string | null;
  durees: boolean;
  descriptions: boolean;
  promos: boolean;
  categories: boolean;
  /** Texte ajouté à la confirmation. */
  messageConfirmation: string;
  /** Bouton « Prendre un autre rendez-vous » après la confirmation. */
  recommencer: boolean;
  /** Mention « Réservation en ligne par Prestia » (retirable en Signature). */
  marque: boolean;
};

export type StyleWidget = {
  teinte: string;
  theme: Theme;
  fond: FondWidget;
  police: Police;
  policeTexte: PoliceTexte;
  arrondis: Arrondis;
  formeBoutons: FormeBoutons;
  ombres: Ombres;
  cadre: CadreWidget;
  espacement: Espacement;
  largeur: LargeurWidget;
};

export type ConfigWidget = {
  version: number;
  integration: IntegrationWidget;
  contenu: ContenuWidget;
  style: StyleWidget;
};

export const LIMITES_WIDGET = { titre: 40, sousTitre: 80, texteBouton: 30, messageConfirmation: 300, domaines: 20 } as const;

export const MODES: Array<{ valeur: ModeWidget; libelle: string; description: string }> = [
  { valeur: "integre", libelle: "Dans la page", description: "Le parcours complet, à l'endroit où vous collez le code." },
  { valeur: "bouton", libelle: "Bouton", description: "Un bouton qui ouvre la réservation dans une fenêtre." },
  { valeur: "flottant", libelle: "Bouton flottant", description: "Toujours visible dans un coin de l'écran, sur toutes les pages." },
];

/* ================================================================== */
/* Fonds et palettes                                                   */
/* ================================================================== */

export type Palette = { fond: string; carte: string; doux: string; ligne: string; texte: string; texteDoux: string; alerte: string; ombre: string };

const TEXTES: Record<Theme, Pick<Palette, "texte" | "texteDoux" | "alerte">> = {
  clair: { texte: "#2A1A24", texteDoux: "#6B5761", alerte: "#B3261E" },
  sombre: { texte: "#F6EEF1", texteDoux: "#BDAEB4", alerte: "#FF8A80" },
};

export const FONDS_WIDGET: Array<{ valeur: FondWidget; libelle: string; theme: Theme | "les-deux"; couleur: string; carte: string; doux: string; ligne: string }> = [
  { valeur: "transparent", libelle: "Celui de votre site", theme: "les-deux", couleur: "transparent", carte: "", doux: "", ligne: "" },
  ...FONDS.map((f) => ({ valeur: f.valeur, libelle: f.libelle, theme: "clair" as const, couleur: f.couleur, carte: "#FFFFFF", doux: f.alterne, ligne: "#E5D7D0" })),
  { valeur: "nuit", libelle: "Nuit", theme: "sombre", couleur: "#1C1519", carte: "#271E23", doux: "#33282E", ligne: "#45373D" },
  { valeur: "ardoise", libelle: "Ardoise", theme: "sombre", couleur: "#171B20", carte: "#20262C", doux: "#2A3138", ligne: "#3B444D" },
  { valeur: "cacao", libelle: "Cacao", theme: "sombre", couleur: "#201813", carte: "#2B211B", doux: "#382B23", ligne: "#4C3C31" },
  { valeur: "foret", libelle: "Forêt", theme: "sombre", couleur: "#141C17", carte: "#1D2720", doux: "#26332A", ligne: "#36473B" },
];

export const fondWidgetDe = (valeur: FondWidget) => FONDS_WIDGET.find((f) => f.valeur === valeur) ?? FONDS_WIDGET[1];
export const fondsDuTheme = (theme: Theme) => FONDS_WIDGET.filter((f) => f.theme === theme || f.theme === "les-deux");

const OMBRES: Record<Ombres, Record<Theme, string>> = {
  aucune: { clair: "none", sombre: "none" },
  douces: { clair: "0 1px 2px rgba(42,26,36,0.06), 0 6px 20px rgba(42,26,36,0.06)", sombre: "0 1px 2px rgba(0,0,0,0.3), 0 6px 20px rgba(0,0,0,0.25)" },
  marquees: { clair: "0 2px 4px rgba(42,26,36,0.08), 0 14px 34px rgba(42,26,36,0.14)", sombre: "0 2px 4px rgba(0,0,0,0.4), 0 14px 34px rgba(0,0,0,0.4)" },
};

export const OMBRES_WIDGET: Array<{ valeur: Ombres; libelle: string }> = [
  { valeur: "aucune", libelle: "Aucune" },
  { valeur: "douces", libelle: "Douces" },
  { valeur: "marquees", libelle: "Marquées" },
];
export const CADRES: Array<{ valeur: CadreWidget; libelle: string }> = [
  { valeur: "aucun", libelle: "Aucun" },
  { valeur: "bordure", libelle: "Bordure" },
  { valeur: "ombre", libelle: "Carte ombrée" },
];
export const ESPACEMENTS: Array<{ valeur: Espacement; libelle: string; marge: string }> = [
  { valeur: "serre", libelle: "Serré", marge: "12px" },
  { valeur: "normal", libelle: "Normal", marge: "24px 16px" },
  { valeur: "large", libelle: "Aéré", marge: "40px 28px" },
];
export const LARGEURS_WIDGET: Array<{ valeur: LargeurWidget; libelle: string; pixels: number | null }> = [
  { valeur: "etroite", libelle: "Étroite", pixels: 560 },
  { valeur: "moyenne", libelle: "Moyenne", pixels: 760 },
  { valeur: "large", libelle: "Large", pixels: 1080 },
  { valeur: "pleine", libelle: "Toute la place", pixels: null },
];
export const POSITIONS: Array<{ valeur: PositionFlottant; libelle: string }> = [
  { valeur: "droite", libelle: "En bas à droite" },
  { valeur: "gauche", libelle: "En bas à gauche" },
];
export const TAILLES_BOUTON: Array<{ valeur: TailleBouton; libelle: string }> = [
  { valeur: "normal", libelle: "Normal" },
  { valeur: "grand", libelle: "Grand" },
];

/** Couleurs effectives du widget. */
export function palette(style: StyleWidget): Palette {
  const textes = TEXTES[style.theme];
  const ombre = OMBRES[style.ombres][style.theme];
  if (style.fond === "transparent") {
    return style.theme === "clair"
      ? { fond: "transparent", carte: "#FFFFFF", doux: "rgba(42,26,36,0.06)", ligne: "rgba(42,26,36,0.16)", ombre, ...textes }
      : { fond: "transparent", carte: "rgba(255,255,255,0.06)", doux: "rgba(255,255,255,0.09)", ligne: "rgba(255,255,255,0.18)", ombre, ...textes };
  }
  const f = fondWidgetDe(style.fond);
  return { fond: f.couleur, carte: f.carte, doux: f.doux, ligne: f.ligne, ombre, ...textes };
}

/* ================================================================== */
/* Valeurs par défaut et modèles                                       */
/* ================================================================== */

export const STYLE_WIDGET_DEFAUT: StyleWidget = {
  teinte: "#7A2E4D",
  theme: "clair",
  fond: "creme",
  police: "fraunces",
  policeTexte: "dmsans",
  arrondis: "doux",
  formeBoutons: "pilule",
  ombres: "douces",
  cadre: "aucun",
  espacement: "normal",
  largeur: "large",
};

export const TITRE_DEFAUT = "Réserver";
export const TEXTE_BOUTON_DEFAUT = "Prendre rendez-vous";

export function configWidgetParDefaut(teinte?: string | null): ConfigWidget {
  return {
    version: VERSION_WIDGET,
    integration: { mode: "integre", texteBouton: TEXTE_BOUTON_DEFAUT, position: "droite", tailleBouton: "normal", iconeBouton: true },
    contenu: {
      titre: TITRE_DEFAUT,
      sousTitre: "",
      enTete: true,
      etapes: true,
      recapitulatif: true,
      prestations: [],
      prestationDepart: null,
      durees: true,
      descriptions: true,
      promos: true,
      categories: true,
      messageConfirmation: "",
      recommencer: true,
      marque: true,
    },
    style: { ...STYLE_WIDGET_DEFAUT, teinte: estTeinte(teinte) ? teinte : STYLE_WIDGET_DEFAUT.teinte },
  };
}

export type ModeleWidget = { id: string; nom: string; description: string; style: Omit<StyleWidget, "largeur" | "teinte"> & { teinte: string } };

/** Points de départ en un clic : la largeur choisie est gardée. */
export const MODELES_WIDGET: ModeleWidget[] = [
  { id: "prestia", nom: "Prestia", description: "Crème, prune et Fraunces.", style: { ...STYLE_WIDGET_DEFAUT } },
  { id: "discret", nom: "Discret", description: "Se fond dans votre site.",
    style: { ...STYLE_WIDGET_DEFAUT, fond: "transparent", police: "dmsans", ombres: "aucune", cadre: "aucun", espacement: "serre" } },
  { id: "petale", nom: "Pétale", description: "Douce et romantique.",
    style: { ...STYLE_WIDGET_DEFAUT, teinte: "#B4456B", fond: "rose", police: "cormorant", policeTexte: "nunito", arrondis: "arrondis" } },
  { id: "minimal", nom: "Minimal", description: "Noir, blanc, net.",
    style: { ...STYLE_WIDGET_DEFAUT, teinte: "#2A1A24", fond: "blanc", police: "dmsans", arrondis: "nets", formeBoutons: "carre", ombres: "aucune", cadre: "bordure" } },
  { id: "sauge", nom: "Sauge", description: "Naturelle et apaisante.",
    style: { ...STYLE_WIDGET_DEFAUT, teinte: "#47735C", fond: "sauge", police: "dmserif", policeTexte: "lora" } },
  { id: "terracotta", nom: "Terracotta", description: "Chaleureuse et solaire.",
    style: { ...STYLE_WIDGET_DEFAUT, teinte: "#C0603F", fond: "sable", police: "poppins", policeTexte: "poppins", arrondis: "arrondis" } },
  { id: "editorial", nom: "Éditorial", description: "Comme un magazine.",
    style: { ...STYLE_WIDGET_DEFAUT, teinte: "#2F3E5C", fond: "creme", police: "playfair", policeTexte: "lora", arrondis: "nets", formeBoutons: "carre", cadre: "bordure" } },
  { id: "nuit", nom: "Nuit", description: "Sombre et élégante.",
    style: { ...STYLE_WIDGET_DEFAUT, teinte: "#D98AA8", theme: "sombre", fond: "nuit", police: "bodoni", policeTexte: "montserrat", ombres: "marquees" } },
];

export function appliquerModele(config: ConfigWidget, modele: ModeleWidget): ConfigWidget {
  return { ...config, style: { ...modele.style, largeur: config.style.largeur } };
}

/** Modèle dont le style est appliqué tel quel (la largeur, gardée, ne compte pas). */
export function modeleActif(style: StyleWidget): ModeleWidget | null {
  return (
    MODELES_WIDGET.find((m) =>
      (Object.keys(m.style) as Array<keyof StyleWidget>).filter((k) => k !== "largeur").every((k) => (m.style as Partial<StyleWidget>)[k] === style[k]),
    ) ?? null
  );
}

/** Reprend les couleurs, polices et formes de la page Signature. */
export function styleDepuisPage(config: ConfigWidget, page: StyleSignature): ConfigWidget {
  return {
    ...config,
    style: {
      ...config.style,
      teinte: page.teinte,
      theme: "clair",
      fond: page.fond,
      police: page.police,
      policeTexte: page.policeTexte,
      arrondis: page.arrondis,
      formeBoutons: page.formeBoutons,
      ombres: page.ombres,
    },
  };
}

/* ================================================================== */
/* Formule                                                             */
/* ================================================================== */

/** Ce qui ne s'applique en ligne qu'avec la formule Signature (tout se règle et se voit en aperçu). */
export function reglagesSignature(config: ConfigWidget): string[] {
  const s = config.style;
  const d = STYLE_WIDGET_DEFAUT;
  const liste: string[] = [];
  if (s.theme !== d.theme || s.fond !== d.fond) liste.push("fond");
  if (s.police !== d.police || s.policeTexte !== d.policeTexte) liste.push("polices");
  if (s.arrondis !== d.arrondis || s.formeBoutons !== d.formeBoutons) liste.push("formes");
  if (s.ombres !== d.ombres || s.espacement !== d.espacement) liste.push("ombres et marges");
  if (!config.contenu.marque) liste.push("mention Prestia retirée");
  return liste;
}

/** Réglages appliqués en ligne : sans Signature, le style de base avec la couleur, la largeur et le cadre choisis. */
export function configEnLigne(config: ConfigWidget, signature: boolean): ConfigWidget {
  if (signature) return config;
  const s = config.style;
  return {
    ...config,
    contenu: { ...config.contenu, marque: true },
    style: { ...STYLE_WIDGET_DEFAUT, teinte: s.teinte, largeur: s.largeur, cadre: s.cadre },
  };
}

/* ================================================================== */
/* Lecture sûre                                                        */
/* ================================================================== */

const objet = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const booleen = (v: unknown, defaut: boolean) => (typeof v === "boolean" ? v : defaut);
const texte = (v: unknown, max: number, defaut = "") => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max).trimEnd() : defaut);
function parmi<T extends string>(v: unknown, valeurs: readonly T[], defaut: T): T {
  return typeof v === "string" && (valeurs as readonly string[]).includes(v) ? (v as T) : defaut;
}
export const estTeinte = (v: unknown): v is string => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v);

/** Réglages lus dans la base (ou reçus par l'aperçu), toujours valides en sortie. */
export function lireConfigWidget(brut: unknown, teinteAtelier?: string | null): ConfigWidget {
  const defaut = configWidgetParDefaut(teinteAtelier);
  const c = objet(brut);
  const i = objet(c.integration);
  const ct = objet(c.contenu);
  const st = objet(c.style);
  const di = defaut.integration;
  const dc = defaut.contenu;
  const ds = defaut.style;

  const theme = parmi(st.theme, ["clair", "sombre"] as const, ds.theme);
  const fondsPossibles = fondsDuTheme(theme).map((f) => f.valeur);
  const prestations = Array.isArray(ct.prestations)
    ? [...new Set(ct.prestations.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64))].slice(0, 200)
    : [];

  return {
    version: VERSION_WIDGET,
    integration: {
      mode: parmi(i.mode, MODES.map((m) => m.valeur), di.mode),
      texteBouton: texte(i.texteBouton, LIMITES_WIDGET.texteBouton, di.texteBouton) || di.texteBouton,
      position: parmi(i.position, ["droite", "gauche"] as const, di.position),
      tailleBouton: parmi(i.tailleBouton, ["normal", "grand"] as const, di.tailleBouton),
      iconeBouton: booleen(i.iconeBouton, di.iconeBouton),
    },
    contenu: {
      titre: texte(ct.titre, LIMITES_WIDGET.titre, dc.titre),
      sousTitre: texte(ct.sousTitre, LIMITES_WIDGET.sousTitre),
      enTete: booleen(ct.enTete, dc.enTete),
      etapes: booleen(ct.etapes, dc.etapes),
      recapitulatif: booleen(ct.recapitulatif, dc.recapitulatif),
      prestations,
      prestationDepart: typeof ct.prestationDepart === "string" && ct.prestationDepart.length <= 64 ? ct.prestationDepart : null,
      durees: booleen(ct.durees, dc.durees),
      descriptions: booleen(ct.descriptions, dc.descriptions),
      promos: booleen(ct.promos, dc.promos),
      categories: booleen(ct.categories, dc.categories),
      messageConfirmation: typeof ct.messageConfirmation === "string" ? ct.messageConfirmation.slice(0, LIMITES_WIDGET.messageConfirmation) : "",
      recommencer: booleen(ct.recommencer, dc.recommencer),
      marque: booleen(ct.marque, dc.marque),
    },
    style: {
      teinte: estTeinte(st.teinte) ? st.teinte.toUpperCase() : ds.teinte,
      theme,
      fond: parmi(st.fond, fondsPossibles, theme === "clair" ? ds.fond : "nuit"),
      police: parmi(st.police, POLICES.map((p) => p.valeur), ds.police),
      policeTexte: parmi(st.policeTexte, POLICES_TEXTE.map((p) => p.valeur), ds.policeTexte),
      arrondis: parmi(st.arrondis, ARRONDIS.map((a) => a.valeur), ds.arrondis),
      formeBoutons: parmi(st.formeBoutons, FORMES_BOUTONS.map((f) => f.valeur), ds.formeBoutons),
      ombres: parmi(st.ombres, OMBRES_WIDGET.map((o) => o.valeur), ds.ombres),
      cadre: parmi(st.cadre, CADRES.map((c) => c.valeur), ds.cadre),
      espacement: parmi(st.espacement, ESPACEMENTS.map((e) => e.valeur), ds.espacement),
      largeur: parmi(st.largeur, LARGEURS_WIDGET.map((l) => l.valeur), ds.largeur),
    },
  };
}

/** Changement de thème : le fond suit (le fond transparent est gardé). */
export function changerTheme(config: ConfigWidget, theme: Theme): ConfigWidget {
  const fond = config.style.fond === "transparent" ? "transparent" : theme === "clair" ? "creme" : "nuit";
  return { ...config, style: { ...config.style, theme, fond } };
}

export const memeConfigWidget = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* ================================================================== */
/* Couleurs                                                            */
/* ================================================================== */

function luminance(hex: string) {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Rapport de contraste entre deux couleurs (1 à 21). */
export function contraste(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Texte des boutons : blanc ou encre, selon la couleur principale. */
export const texteSurTeinte = (teinte: string) => couleurTexte(teinte);

/** La couleur principale se distingue-t-elle du fond ? (Fond transparent : on ne peut pas savoir.) */
export function teinteVisible(style: StyleWidget) {
  const p = palette(style);
  if (p.fond === "transparent") return true;
  return contraste(style.teinte, p.fond) >= 2.2;
}

/* ================================================================== */
/* Thème appliqué                                                      */
/* ================================================================== */

/** Attribut posé sur l'élément racine du widget : toutes les règles ci-dessous s'y limitent. */
export const ATTRIBUT_WIDGET = "data-prestia-widget";

/** Variables CSS du widget (à poser en style sur l'élément racine). */
export function variablesWidget(style: StyleWidget): Record<string, string> {
  const p = palette(style);
  const largeur = LARGEURS_WIDGET.find((l) => l.valeur === style.largeur)?.pixels ?? null;
  const cadre = style.cadre;
  return {
    "--teinte": style.teinte,
    "--w-sur-teinte": texteSurTeinte(style.teinte),
    "--w-fond": p.fond,
    "--w-carte": p.carte,
    "--w-doux": p.doux,
    "--w-ligne": p.ligne,
    "--w-texte": p.texte,
    "--w-texte-doux": p.texteDoux,
    "--w-alerte": p.alerte,
    "--w-ombre": p.ombre,
    "--w-police": policeDe(style.police).famille,
    "--w-police-texte": policeTexteDe(style.policeTexte).famille,
    "--w-rayon": arrondisDe(style.arrondis).rayon,
    "--w-rayon-grand": arrondisDe(style.arrondis).grand,
    "--w-rayon-bouton": formeBoutonsDe(style.formeBoutons).rayon,
    "--w-marge": ESPACEMENTS.find((e) => e.valeur === style.espacement)?.marge ?? "24px 16px",
    "--w-largeur": largeur ? `${largeur}px` : "none",
    "--w-cadre-bordure": cadre === "bordure" ? `1px solid ${p.ligne}` : "0",
    "--w-cadre-ombre": cadre === "ombre" ? OMBRES.marquees[style.theme] : "none",
    "--w-cadre-fond": cadre === "aucun" ? "transparent" : p.fond === "transparent" ? p.carte : p.fond,
  };
}

const W = `[${ATTRIBUT_WIDGET}]`;

/**
 * Feuille du widget : remplace les couleurs, polices et arrondis du module de réservation
 * par ceux choisis, sans toucher à la configuration Tailwind du projet.
 */
export const FEUILLE_WIDGET = `
${W} { font-family: var(--w-police-texte); color: var(--w-texte); background: var(--w-fond); }
${W} .font-sans { font-family: var(--w-police-texte); }
${W} .font-display { font-family: var(--w-police); }
${W} .bg-surface { background-color: transparent; }
${W} .bg-raised { background-color: var(--w-carte); }
${W} .bg-nude { background-color: var(--w-doux); }
${W} .text-ink { color: var(--w-texte); }
${W} .text-ink-muted { color: var(--w-texte-doux); }
${W} .placeholder\\:text-ink-muted::placeholder { color: var(--w-texte-doux); }
${W} .text-alerte { color: var(--w-alerte); }
${W} .border-alerte { border-color: var(--w-alerte); }
${W} .border-line { border-color: var(--w-ligne); }
${W} .bg-line { background-color: var(--w-ligne); }
${W} .divide-line > * + * { border-color: var(--w-ligne); }
${W} .shadow-card { box-shadow: var(--w-ombre); }
${W} .rounded-md { border-radius: var(--w-rayon); }
${W} .rounded-lg { border-radius: var(--w-rayon-grand); }
${W} .pr-bouton { border-radius: var(--w-rayon-bouton); }
${W} .text-white { color: var(--w-sur-teinte); }
${W} .hover\\:bg-nude:hover { background-color: var(--w-doux); }
${W} .hover\\:bg-raised:hover { background-color: var(--w-carte); }
${W} .hover\\:border-ink-muted:hover { border-color: var(--w-texte-doux); }
${W} .hover\\:text-ink:hover { color: var(--w-texte); }
${W} [data-prestia-reservation] {
  padding: var(--w-marge);
  background: var(--w-cadre-fond);
  border: var(--w-cadre-bordure);
  box-shadow: var(--w-cadre-ombre);
  border-radius: var(--w-rayon-grand);
  max-width: var(--w-largeur);
  margin-left: auto;
  margin-right: auto;
}
${W} [data-prestia-reservation] > div { max-width: none; }
${W} input, ${W} textarea { color: var(--w-texte); }
${W}[data-theme="sombre"] { color-scheme: dark; }
`;

/* ================================================================== */
/* Sites autorisés                                                     */
/* ================================================================== */

/** « https://www.Atelier-Lea.fr/contact » → « atelier-lea.fr » (comme widget_hote dans la base). */
export function hoteDe(site: string | null | undefined): string | null {
  const brut = (site ?? "").trim().toLowerCase();
  if (!brut) return null;
  const hote = brut.replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/^www\.|[:/?#].*$/g, "");
  return hote || null;
}

export const hoteValide = (hote: string) =>
  hote.length <= 120 && /^(localhost|[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+)$/.test(hote);

/** Site autorisé : liste vide, même site, ou sous-domaine d'un site de la liste. Site inconnu : autorisé. */
export function siteAutorise(hote: string | null, domaines: string[]) {
  if (domaines.length === 0 || !hote) return true;
  return domaines.some((d) => hote === d || hote.endsWith(`.${d}`));
}

/* ================================================================== */
/* Codes à copier                                                      */
/* ================================================================== */

const attribut = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const adresseWidget = (origine: string, cle: string) => `${origine}/widget/${cle}`;
export const adresseScript = (origine: string) => `${origine}/widget.js`;

/** Largeur de la fenêtre ouverte par un bouton. */
export const largeurFenetre = (style: StyleWidget) => Math.min(LARGEURS_WIDGET.find((l) => l.valeur === style.largeur)?.pixels ?? 1080, 1080);

export type CodesWidget = { principal: string; lien: string; iframe: string; direct: string };

/**
 * Codes à coller sur le site. Le contenu, les couleurs et les textes du widget se mettent à jour seuls ;
 * seuls le mode et l'apparence du bouton sont écrits dans le code.
 */
export function codesWidget(origine: string, cle: string, config: ConfigWidget): CodesWidget {
  const { integration: i, style } = config;
  const script = `<script src="${adresseScript(origine)}" async></script>`;
  const bouton = [
    `data-texte="${attribut(i.texteBouton)}"`,
    `data-couleur="${style.teinte}"`,
    `data-texte-couleur="${texteSurTeinte(style.teinte)}"`,
    `data-forme="${style.formeBoutons}"`,
    `data-taille="${i.tailleBouton}"`,
    `data-icone="${i.iconeBouton ? "oui" : "non"}"`,
    `data-largeur="${largeurFenetre(style)}"`,
  ];
  // Lien de secours : visible tant que le script n'a pas pris le relais (ou si le site bloque les scripts).
  const secours = `<a href="${adresseWidget(origine, cle)}">${attribut(i.texteBouton)}</a>`;
  const principal =
    i.mode === "integre"
      ? `<div data-prestia-widget="${cle}">${secours}</div>\n${script}`
      : i.mode === "bouton"
        ? `<div data-prestia-bouton="${cle}"\n  ${bouton.join("\n  ")}>${secours}</div>\n${script}`
        : `<div data-prestia-flottant="${cle}"\n  data-position="${i.position}"\n  ${bouton.join("\n  ")}></div>\n${script}`;
  return {
    principal,
    lien: `<a href="${adresseWidget(origine, cle)}" data-prestia-ouvrir="${cle}" data-largeur="${largeurFenetre(style)}">${attribut(i.texteBouton)}</a>\n${script}`,
    iframe: `<iframe src="${adresseWidget(origine, cle)}" title="Prendre rendez-vous" loading="lazy" style="width:100%;height:900px;border:0"></iframe>`,
    direct: adresseWidget(origine, cle),
  };
}

/* ================================================================== */
/* Messages échangés avec le site d'accueil                            */
/* ================================================================== */

/** Messages du widget vers la page qui l'accueille (script widget.js ou aperçu de l'éditeur). */
export const MESSAGE_WIDGET = "prestia:widget";
/** Aperçu de l'éditeur : réglages envoyés au cadre, et cadre prêt à les recevoir. */
export const MESSAGE_APERCU_CONFIG = "prestia:widget-apercu";
export const MESSAGE_APERCU_PRET = "prestia:widget-apercu-pret";
/** Clé réservée à l'aperçu (une vraie clé a au moins 12 caractères). */
export const CLE_APERCU = "apercu";

export type EvenementWidget =
  | { evenement: "pret" }
  | { evenement: "hauteur"; hauteur: number }
  | { evenement: "etape"; etape: string }
  | { evenement: "confirme"; rendezVous: { prestation: string; debut: string; fin: string; prixCentimes: number } }
  | { evenement: "fermer" };
