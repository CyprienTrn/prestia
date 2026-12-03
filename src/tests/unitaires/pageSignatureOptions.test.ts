import { describe, expect, it } from "vitest";
import {
  AMBIANCES,
  CATALOGUE_SECTIONS,
  DISPOSITIONS_ENTETE,
  LIBRES,
  LIMITES,
  NATIFS,
  OPTIONS_ENTETE,
  POLICES_TEXTE,
  accentDe,
  ajouterSection,
  ambianceActive,
  appliquerAmbiance,
  changerDisposition,
  configParDefaut,
  lireConfig,
  nouvelleSection,
  teinteLisible,
  urlPoliceTexte,
  type SectionDe,
} from "@/lib/pageSignature";

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "", teinte: "#7A2E4D" };
const defaut = () => configParDefaut(CONTEXTE);

/** Configuration enregistrée avant l'ajout des nouveaux réglages (version de novembre). */
const ANCIENNE = {
  version: 1,
  style: { teinte: "#47735C", fond: "sauge", police: "dmserif", arrondis: "doux", densite: "aeree", fondAlterne: true },
  entete: { disposition: "epuree", photoId: null, surtitre: "", titre: "Mon atelier", accroche: "", bouton: "Réserver", afficherSpecialites: true, afficherProchaineDispo: true },
  annonce: { active: false, texte: "", style: "teinte" },
  sections: [
    { id: "prestations", type: "prestations", visible: true, titre: "", sousTitre: "" },
    { id: "f1", type: "faq", visible: true, titre: "", sousTitre: "", questions: [{ question: "Q ?", reponse: "R." }] },
  ],
};

describe("pages enregistrées avant les nouveaux réglages", () => {
  it("se relisent sans rien perdre, avec des valeurs par défaut pour le reste", () => {
    const c = lireConfig(ANCIENNE, CONTEXTE);
    expect(c.style).toMatchObject({ teinte: "#47735C", fond: "sauge", police: "dmserif", fondAlterne: true });
    expect(c.style).toMatchObject({
      accent: null,
      policeTexte: "dmsans",
      formeBoutons: "pilule",
      largeur: "normale",
      styleTitres: "classique",
      titresEnCouleur: false,
      separateurs: "aucun",
      ombres: "douces",
    });
    expect(c.entete).toMatchObject({ titre: "Mon atelier", alignement: "gauche", hauteur: "normale", voile: "moyen", cotePhoto: "droite" });
    expect(c.entete.boutonSecondaire).toEqual({ actif: false, texte: "Voir mes réalisations", cible: "realisations" });
    expect(c.sections.every((s) => s.fond === "auto")).toBe(true);
  });

  it("l'en-tête épuré garde son grand titre, les autres un titre moyen", () => {
    expect(lireConfig(ANCIENNE, CONTEXTE).entete.tailleTitre).toBe("l");
    expect(lireConfig({ ...ANCIENNE, entete: { ...ANCIENNE.entete, disposition: "vitrine" } }, CONTEXTE).entete.tailleTitre).toBe("m");
  });

  it("le portrait a une photo ronde par défaut", () => {
    expect(lireConfig({ ...ANCIENNE, entete: { ...ANCIENNE.entete, disposition: "portrait" } }, CONTEXTE).entete.formePhoto).toBe("cercle");
  });
});

describe("lecture sûre des nouveaux réglages", () => {
  it("remplace les valeurs inconnues", () => {
    const c = lireConfig(
      {
        style: { accent: "red", largeur: "geante", policeTexte: "comic", formeBoutons: "etoile", styleTitres: "clignotant", separateurs: "vagues", ombres: "neon", titresEnCouleur: "oui" },
        entete: {
          disposition: "carrousel",
          alignement: "droite",
          hauteur: "immense",
          voile: "total",
          tailleTitre: "xxl",
          cotePhoto: "dessus",
          formePhoto: "etoile",
          boutonSecondaire: { actif: "oui", texte: 12, cible: "<script>" },
        },
        sections: [{ id: "prestations", type: "prestations", visible: true, titre: "", sousTitre: "", fond: "fluo" }],
      },
      CONTEXTE,
    );
    expect(c.style).toMatchObject({ accent: null, largeur: "normale", policeTexte: "dmsans", formeBoutons: "pilule", styleTitres: "classique", separateurs: "aucun", ombres: "douces", titresEnCouleur: false });
    expect(c.entete).toMatchObject({ disposition: "vitrine", alignement: "gauche", hauteur: "normale", voile: "moyen", tailleTitre: "m", cotePhoto: "droite", formePhoto: "rectangle" });
    expect(c.entete.boutonSecondaire).toEqual({ actif: false, texte: "Voir mes réalisations", cible: "realisations" });
    expect(c.sections[0].fond).toBe("auto");
  });

  it("garde une couleur d'accent valide", () => {
    const c = lireConfig({ style: { teinte: "#2F3E5C", accent: "#B08D57" } }, CONTEXTE);
    expect(c.style.accent).toBe("#B08D57");
    expect(accentDe(c.style)).toBe("#B08D57");
    expect(accentDe({ ...c.style, accent: null })).toBe("#2F3E5C");
  });

  it("galerie : photos uniques, au plus douze ; chiffres : quatre au plus ; appel : bouton par défaut", () => {
    const photos = Array.from({ length: 20 }, (_, i) => `p${i % 15}`);
    const c = lireConfig(
      {
        sections: [
          { id: "g", type: "galerie", visible: true, titre: "", sousTitre: "", photos: [...photos, 42, null], disposition: "spirale" },
          { id: "c", type: "chiffres", visible: true, titre: "", sousTitre: "", points: Array.from({ length: 9 }, () => ({ valeur: "1234567890123456789", libelle: "x" })) },
          { id: "a", type: "appel", visible: true, titre: "", sousTitre: "", texte: "Venez", bouton: "", style: "flashy" },
        ],
      },
      CONTEXTE,
    );
    const galerie = c.sections.find((s) => s.type === "galerie") as SectionDe<"galerie">;
    expect(galerie.photos).toHaveLength(LIMITES.photosGalerie);
    expect(new Set(galerie.photos).size).toBe(galerie.photos.length);
    expect(galerie.disposition).toBe("mosaique");
    const chiffres = c.sections.find((s) => s.type === "chiffres") as SectionDe<"chiffres">;
    expect(chiffres.points).toHaveLength(LIMITES.chiffres);
    expect(chiffres.points[0].valeur).toHaveLength(LIMITES.valeurChiffre);
    const appel = c.sections.find((s) => s.type === "appel") as SectionDe<"appel">;
    expect(appel).toMatchObject({ texte: "Venez", bouton: "Réserver", style: "teinte" });
  });
});

describe("catalogues", () => {
  it("neuf dispositions d'en-tête, chacune avec ses réglages", () => {
    expect(DISPOSITIONS_ENTETE).toHaveLength(9);
    for (const d of DISPOSITIONS_ENTETE) expect(OPTIONS_ENTETE[d.valeur]).toBeDefined();
  });

  it("la bibliothèque propose toutes les sections libres, et seulement elles", () => {
    const libres = Object.values(CATALOGUE_SECTIONS).filter((c) => !c.natif).map((c) => c.type);
    expect([...LIBRES].sort()).toEqual([...libres].sort());
    expect(LIBRES.some((t) => (NATIFS as string[]).includes(t))).toBe(false);
  });

  it("une nouvelle section commence avec un fond automatique, et des chiffres vides (rien d'inventé n'est publié)", () => {
    for (const type of LIBRES) expect(nouvelleSection(type).fond).toBe("auto");
    const chiffres = nouvelleSection("chiffres") as SectionDe<"chiffres">;
    expect(chiffres.points.every((p) => p.valeur === "" && p.libelle === "")).toBe(true);
  });

  it("charge les polices de texte absentes de l'application", () => {
    expect(urlPoliceTexte("dmsans")).toBeNull();
    for (const p of POLICES_TEXTE.filter((p) => p.valeur !== "dmsans")) expect(urlPoliceTexte(p.valeur)).toMatch(/^https:\/\/fonts\.googleapis\.com\//);
  });
});

describe("ambiances", () => {
  it("neuf ambiances aux boutons lisibles, aux accents lisibles sur fond clair", () => {
    expect(AMBIANCES).toHaveLength(9);
    for (const a of AMBIANCES) {
      expect(teinteLisible(a.style.teinte)).toBe(true);
      if (a.style.accent) expect(a.style.accent).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("chaque ambiance appliquée est reconnue, et ne l'est plus après une retouche", () => {
    for (const a of AMBIANCES) {
      const c = appliquerAmbiance(defaut(), a);
      expect(ambianceActive(c)).toBe(a.id);
      expect(ambianceActive({ ...c, style: { ...c.style, largeur: c.style.largeur === "large" ? "etroite" : "large" } })).toBeUndefined();
    }
  });

  it("une ambiance règle aussi l'en-tête qui va avec, sans toucher aux textes", () => {
    const depart = { ...defaut(), entete: { ...defaut().entete, titre: "Mon titre" } };
    const studio = AMBIANCES.find((a) => a.id === "studio")!;
    const c = appliquerAmbiance(depart, studio);
    expect(c.entete).toMatchObject({ disposition: "scindee", hauteur: "ecran", titre: "Mon titre" });
  });
});

describe("changer de disposition", () => {
  it("le portrait passe la photo en cercle, et la quitter revient au rectangle", () => {
    const portrait = changerDisposition(defaut(), "portrait");
    expect(portrait.entete.formePhoto).toBe("cercle");
    expect(changerDisposition(portrait, "vitrine").entete.formePhoto).toBe("rectangle");
  });

  it("une arche choisie est gardée d'une disposition à l'autre", () => {
    const arche = { ...defaut(), entete: { ...defaut().entete, formePhoto: "arche" as const } };
    expect(changerDisposition(arche, "portrait").entete.formePhoto).toBe("arche");
  });

  it("ajouter une galerie la place après la section choisie", () => {
    const { config, id } = ajouterSection(defaut(), "galerie", "prestations");
    expect(config.sections[1]).toMatchObject({ id, type: "galerie", photos: [], disposition: "mosaique" });
  });
});
