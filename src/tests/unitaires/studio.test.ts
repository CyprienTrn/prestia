import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useHistorique } from "@/components/studio/Controles";
import {
  FORMATS,
  STYLE_CARTE,
  STYLE_TEXTE,
  aimanter,
  boiteDuCalque,
  calqueForme,
  calqueImage,
  calquePseudo,
  calqueSous,
  calqueTexte,
  changerFormat,
  compteDuPseudo,
  couperLignes,
  dansBoite,
  deplacerDansLaPile,
  documentPourModele,
  dupliquerCalque,
  fondUni,
  imageVide,
  lireDocument,
  mettreEnPageCarte,
  mettreEnPageTexte,
  nettoyerPseudo,
  nomDuCalque,
  nomFichier,
  photosManquantes,
  prestationsDeLaCarte,
  pseudosVides,
  pseudoValide,
  supprimerCalque,
  texteDuPseudo,
  type Calque,
  type DocumentVisuel,
  type DonneesVisuel,
  type FormatVisuel,
  type Mesureur,
  type PrestationCarte,
} from "@/lib/studio";
import { MODELES, creerDocument, modelesDu, paletteDe, reglagesParDefaut } from "@/lib/studioModeles";

/** Mesure de test : chaque caractère fait la moitié de la taille de la police. */
const mesurer: Mesureur = (texte, police) => texte.length * Number(/([\d.]+)px/.exec(police)![1]) * 0.5;

const PRESTATIONS: PrestationCarte[] = [
  { id: "a", nom: "Pose complète gel", categorie: "Gel", prixCentimes: 5500, dureeMinutes: 90, description: "Couleur unie" },
  { id: "c", nom: "Manucure russe", categorie: "Manucure", prixCentimes: 3500, dureeMinutes: 60, description: "" },
  { id: "b", nom: "Remplissage gel", categorie: "Gel", prixCentimes: 4200, dureeMinutes: 75, description: "" },
];
const DONNEES: DonneesVisuel = { nomAtelier: "Atelier Cyp", instagramAtelier: "atelier.cyp", instagramCliente: "", prestations: PRESTATIONS };

const doc = (calques: Calque[], format: FormatVisuel = "post"): DocumentVisuel => ({ version: 1, type: "photo", format, fond: fondUni("#FFFFFF"), calques });

/* ------------------------------------------------------------------ */
/* Comptes Instagram                                                   */
/* ------------------------------------------------------------------ */

describe("Comptes Instagram", () => {
  it("nettoie ce qu'on colle : @, adresse du profil, espaces, caractères interdits", () => {
    expect(nettoyerPseudo("@Lea.Nails")).toBe("Lea.Nails");
    expect(nettoyerPseudo("https://www.instagram.com/lea.nails_/?hl=fr")).toBe("lea.nails_");
    expect(nettoyerPseudo("  @@lea nails! ")).toBe("leanails");
    expect(nettoyerPseudo("x".repeat(40))).toHaveLength(30);
    expect(pseudoValide("lea.nails_")).toBe(true);
    expect(pseudoValide("")).toBe(false);
  });

  it("le compte vient de l'atelier, de la cliente ou de la saisie", () => {
    const d = { instagramAtelier: "@atelier.cyp", instagramCliente: "lea.nails" };
    expect(compteDuPseudo({ source: "atelier", valeur: "" }, d)).toBe("atelier.cyp");
    expect(compteDuPseudo({ source: "cliente", valeur: "" }, d)).toBe("lea.nails");
    expect(compteDuPseudo({ source: "manuel", valeur: "@autre" }, d)).toBe("autre");
  });

  it("préfixe, et en attendant un compte : un exemple signalé comme tel", () => {
    const c = { ...calquePseudo("cliente", 0, 0, 400), prefixe: "Pose de " };
    expect(texteDuPseudo(c, DONNEES)).toEqual({ texte: "Pose de @sa.cliente", exemple: true });
    expect(texteDuPseudo(c, { ...DONNEES, instagramCliente: "lea" })).toEqual({ texte: "Pose de @lea", exemple: false });
  });

  it("repère les @ affichés encore vides (absents de l'image exportée)", () => {
    const d = doc([calquePseudo("atelier", 0, 0, 400), calquePseudo("cliente", 0, 50, 400), { ...calquePseudo("cliente", 0, 100, 400), masque: true }]);
    expect(pseudosVides(d, DONNEES).map((c) => c.source)).toEqual(["cliente"]);
  });
});

/* ------------------------------------------------------------------ */
/* Mise en page                                                        */
/* ------------------------------------------------------------------ */

describe("Mise en page du texte", () => {
  it("coupe aux espaces, garde les retours à la ligne, ne coupe pas un mot trop long", () => {
    const police = "500 20px x";
    expect(couperLignes("un deux trois quatre", 100, mesurer, police)).toEqual(["un deux", "trois", "quatre"]);
    expect(couperLignes("un\ndeux", 1000, mesurer, police)).toEqual(["un", "deux"]);
    expect(couperLignes("anticonstitutionnellement", 50, mesurer, police)).toEqual(["anticonstitutionnellement"]);
  });

  it("hauteur : lignes × interligne, plus la marge de la pastille ; majuscules appliquées", () => {
    const style = { ...STYLE_TEXTE, taille: 40, interligne: 1.5, majuscules: true };
    const mise = mettreEnPageTexte("bonjour à vous", style, 2000, mesurer);
    expect(mise.lignes.map((l) => l.texte)).toEqual(["BONJOUR À VOUS"]);
    expect(mise.hauteur).toBe(60);
    expect(mettreEnPageTexte("bonjour", { ...style, fond: { couleur: "#FFFFFF", opacite: 1, marge: 20, rayon: 999 } }, 2000, mesurer).hauteur).toBe(100);
  });
});

describe("Carte des prestations", () => {
  it("toutes, ou celles choisies dans l'ordre choisi ; catégories regroupées si affichées", () => {
    expect(prestationsDeLaCarte(STYLE_CARTE, PRESTATIONS).map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(prestationsDeLaCarte({ ...STYLE_CARTE, categories: false }, PRESTATIONS).map((p) => p.id)).toEqual(["a", "c", "b"]);
    expect(prestationsDeLaCarte({ ...STYLE_CARTE, categories: false, prestations: ["b", "inconnue", "a"] }, PRESTATIONS).map((p) => p.id)).toEqual(["b", "a"]);
  });

  it("une catégorie, puis ses prestations, avec prix et durée", () => {
    const mise = mettreEnPageCarte({ ...STYLE_CARTE, hauteurMax: 5000 }, prestationsDeLaCarte(STYLE_CARTE, PRESTATIONS), 800, mesurer);
    expect(mise.elements.map((e) => (e.type === "categorie" ? `# ${e.texte}` : `${e.nom.join(" ")} ${e.prix} ${e.detail}`).replace(/\s/g, " "))).toEqual([
      "# GEL",
      "Pose complète gel 55 € 1 h 30",
      "Remplissage gel 42 € 1 h 15",
      "# MANUCURE",
      "Manucure russe 35 € 1 h",
    ]);
    expect(mise.reduite).toBe(false);
  });

  it("trop longue : le texte rétrécit juste assez pour tenir", () => {
    const pleine = mettreEnPageCarte({ ...STYLE_CARTE, hauteurMax: 5000 }, PRESTATIONS, 800, mesurer);
    const serree = mettreEnPageCarte({ ...STYLE_CARTE, hauteurMax: pleine.hauteur * 0.7 }, PRESTATIONS, 800, mesurer);
    expect(serree.reduite).toBe(true);
    expect(serree.deborde).toBe(false);
    expect(serree.hauteur).toBeLessThanOrEqual(pleine.hauteur * 0.7);
    expect(serree.taille).toBeLessThan(STYLE_CARTE.taille);
    expect(serree.taille).toBeGreaterThan(STYLE_CARTE.taille * 0.6);
  });

  it("impossible même au plus petit : signalé", () => {
    const mise = mettreEnPageCarte({ ...STYLE_CARTE, hauteurMax: 30 }, PRESTATIONS, 800, mesurer);
    expect(mise.deborde).toBe(true);
    expect(mise.taille).toBe(20);
  });
});

/* ------------------------------------------------------------------ */
/* Sélection et placement                                              */
/* ------------------------------------------------------------------ */

describe("Sélection et placement", () => {
  it("point dans une boîte, rotation comprise", () => {
    const b = { x: 100, y: 100, largeur: 200, hauteur: 20, rotation: 90 };
    expect(dansBoite(200, 110, b)).toBe(true);
    expect(dansBoite(290, 110, b)).toBe(false);
    expect(dansBoite(200, 190, b)).toBe(true);
  });

  it("choisit le calque le plus haut, sauf masqué ou verrouillé", () => {
    const dessous = calqueForme(0, 0, 500, 500, "#000000");
    const dessus = calqueTexte("Titre", 100, 100, 300, { taille: 40 });
    const d = doc([dessous, dessus]);
    const boites = new Map(d.calques.map((c) => [c.id, boiteDuCalque(c, DONNEES, mesurer)]));
    expect(calqueSous(150, 110, d, boites)?.id).toBe(dessus.id);
    expect(calqueSous(450, 450, d, boites)?.id).toBe(dessous.id);
    const verrouille = { ...d, calques: [dessous, { ...dessus, verrouille: true }] };
    expect(calqueSous(150, 110, verrouille, boites)?.id).toBe(dessous.id);
    expect(calqueSous(900, 900, d, boites)).toBeNull();
  });

  it("aimante au centre du visuel et aux autres éléments, sinon laisse libre", () => {
    const centre = aimanter(437, 300, 200, 50, "post", []);
    expect(centre.x).toBe(440);
    expect(centre.reperes).toContainEqual({ axe: "x", position: 540 });
    const aligne = aimanter(203, 700, 100, 40, "post", [{ x: 200, y: 100, largeur: 300, hauteur: 50, rotation: 0 }]);
    expect(aligne.x).toBe(200);
    expect(aimanter(300, 300, 100, 40, "post", [], 5)).toEqual({ x: 300, y: 300, reperes: [] });
  });

  it("dupliquer, supprimer, changer de plan", () => {
    const a = calqueTexte("A", 0, 0, 100);
    const b = calqueTexte("B", 0, 0, 100);
    const d = doc([a, b]);
    const copie = dupliquerCalque(d, a.id);
    expect(copie.doc.calques.map((c) => (c as { texte: string }).texte)).toEqual(["A", "A", "B"]);
    expect(copie.doc.calques[1]).toMatchObject({ id: copie.id, x: 30, y: 30 });
    expect(supprimerCalque(d, a.id).calques).toEqual([b]);
    expect(deplacerDansLaPile(d, a.id, Infinity).calques.map((c) => c.id)).toEqual([b.id, a.id]);
    expect(deplacerDansLaPile(d, a.id, -1)).toEqual(d);
  });

  it("changement de format : chaque élément garde sa place relative", () => {
    const image = calqueImage(null, 0, 575, 1080, 200);
    const apres = changerFormat(doc([image]), "story");
    const c = apres.calques[0] as typeof image;
    expect(c.y + c.hauteur / 2).toBeCloseTo((675 / 1350) * 1920);
    expect(apres.format).toBe("story");
  });
});

/* ------------------------------------------------------------------ */
/* Lecture sûre                                                        */
/* ------------------------------------------------------------------ */

describe("Lecture d'un document enregistré", () => {
  it("rejette ce qui n'est pas un visuel", () => {
    expect(lireDocument(null)).toBeNull();
    expect(lireDocument({ type: "affiche" })).toBeNull();
  });

  it("corrige les valeurs : police inconnue, nombre hors bornes, adresse d'image douteuse, calque inconnu", () => {
    const lu = lireDocument({
      type: "carte",
      format: "geant",
      fond: { couleur: "rouge", image: { source: "javascript:alert(1)", zoom: 99 }, voile: { opacite: 5 } },
      calques: [
        { type: "texte", texte: "Bonjour", x: 1e9, style: { police: "comic", taille: 9999, graisse: 900 } },
        { type: "video" },
        { type: "image", image: { source: "https://x.supabase.co/storage/p.jpg" } },
      ],
    })!;
    expect(lu.format).toBe("post");
    expect(lu.fond).toMatchObject({ couleur: "#FBF7F4", voile: { opacite: 0.9 } });
    expect(lu.fond.image).toMatchObject({ source: null, zoom: 5 });
    expect(lu.calques).toHaveLength(2);
    expect(lu.calques[0]).toMatchObject({ type: "texte", x: 4000, style: { police: "dmsans", taille: 400, graisse: 500 } });
    expect((lu.calques[1] as { image: { source: string } }).image.source).toBe("https://x.supabase.co/storage/p.jpg");
  });

  it("un modèle enregistré ne garde pas les photos de l'appareil", () => {
    const d: DocumentVisuel = {
      ...doc([calqueImage("blob:http://localhost/1", 0, 0, 100, 100), calqueImage("https://x.supabase.co/p.jpg", 0, 0, 100, 100)]),
      fond: fondUni("#FFFFFF", imageVide("data:image/png;base64,AAAA")),
    };
    const m = documentPourModele(d);
    expect(m.fond.image?.source).toBeNull();
    expect(m.calques.map((c) => (c as { image: { source: string | null } }).image.source)).toEqual([null, "https://x.supabase.co/p.jpg"]);
  });

  it("emplacement photo vide : repéré avant l'export", () => {
    expect(photosManquantes(doc([calqueImage(null, 0, 0, 10, 10)]))).toBe(true);
    expect(photosManquantes(doc([{ ...calqueImage(null, 0, 0, 10, 10), masque: true }]))).toBe(false);
    expect(photosManquantes({ ...doc([]), fond: fondUni("#FFFFFF", imageVide()) })).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Modèles prêts à l'emploi                                            */
/* ------------------------------------------------------------------ */

describe("Modèles", () => {
  const formats: FormatVisuel[] = ["post", "carre", "story"];

  it("chaque modèle, dans chaque format, donne un document valide qui tient dans l'image", () => {
    for (const m of MODELES) {
      for (const format of formats) {
        const r = { ...reglagesParDefaut(m.type, "Atelier Cyp", "https://x.supabase.co/p.jpg"), modele: m.id, format, photo2: "https://x.supabase.co/q.jpg" };
        const d = creerDocument(m.type, r, "#47735C");
        const { largeur: W, hauteur: H } = FORMATS[format];
        expect(lireDocument(JSON.parse(JSON.stringify(d))), `${m.id} ${format}`).toEqual(d);
        for (const c of d.calques) {
          const b = boiteDuCalque(c, DONNEES, mesurer);
          expect(b.x, `${m.id} ${format} ${nomDuCalque(c, DONNEES)}`).toBeGreaterThanOrEqual(0);
          expect(b.x + b.largeur).toBeLessThanOrEqual(W);
          expect(b.y).toBeGreaterThanOrEqual(0);
          expect(b.y).toBeLessThan(H);
        }
      }
    }
  });

  it("carte : titre et carte toujours là ; photo : la photo choisie est utilisée", () => {
    for (const m of modelesDu("carte")) {
      const d = creerDocument("carte", { ...reglagesParDefaut("carte", "Atelier Cyp", "https://x/p.jpg"), modele: m.id }, "#7A2E4D");
      expect(d.calques.some((c) => c.role === "titre"), m.id).toBe(true);
      expect(d.calques.some((c) => c.type === "carte"), m.id).toBe(true);
    }
    for (const m of modelesDu("photo")) {
      const d = creerDocument("photo", { ...reglagesParDefaut("photo", "Atelier Cyp", "https://x/p.jpg"), modele: m.id }, "#7A2E4D");
      const sources = [d.fond.image?.source, ...d.calques.map((c) => (c.type === "image" ? c.image.source : null))];
      expect(sources, m.id).toContain("https://x/p.jpg");
    }
  });

  it("@ de l'atelier et de la cliente affichés ou masqués selon les réglages", () => {
    const r = { ...reglagesParDefaut("photo", "Atelier Cyp", "https://x/p.jpg"), atelier: false, cliente: true };
    const d = creerDocument("photo", r, "#7A2E4D");
    expect(d.calques.find((c) => c.role === "pseudoAtelier")?.masque).toBe(true);
    expect(d.calques.find((c) => c.role === "pseudoCliente")?.masque).toBe(false);
  });

  it("« Ma couleur » : la couleur de l'atelier", () => {
    expect(paletteDe("atelier", "#47735C").accent).toBe("#47735C");
    expect(paletteDe("inconnue", "#47735C").id).toBe("prune");
  });
});

describe("Divers", () => {
  it("nom du fichier exporté", () => {
    expect(nomFichier("carte", new Date(2026, 10, 24))).toBe("prestia-carte-2026-11-24.jpg");
    expect(nomFichier("photo", new Date(2026, 0, 5))).toBe("prestia-photo-2026-01-05.jpg");
  });

  it("historique : annuler, rétablir, et une série de modifications compte pour une étape", () => {
    const { result } = renderHook(() => useHistorique(0));
    act(() => result.current.modifier(1));
    act(() => result.current.modifier(2, "glisser"));
    act(() => result.current.modifier(3, "glisser"));
    expect(result.current.present).toBe(3);
    act(() => result.current.annuler());
    expect(result.current.present).toBe(1);
    act(() => result.current.refaire());
    expect(result.current.present).toBe(3);
    act(() => result.current.annuler());
    act(() => result.current.annuler());
    expect(result.current.present).toBe(0);
    expect(result.current.peutAnnuler).toBe(false);
  });
});
