import { describe, expect, it } from "vitest";
import {
  AMBIANCES,
  CATALOGUE_SECTIONS,
  LIMITES,
  NATIFS,
  ajouterSection,
  appliquerAmbiance,
  basculerSection,
  configParDefaut,
  deplacerSection,
  deplacerVers,
  dupliquerSection,
  lireConfig,
  majSection,
  nomSection,
  supprimerSection,
  teinteLisible,
  titreSection,
  urlPolice,
  urlSure,
  type ConfigSignature,
} from "@/lib/pageSignature";

const PAGE = { nomAtelier: "Atelier Cyp", description: "Poses gel", teinte: "#A8325E" };
const types = (c: ConfigSignature) => c.sections.map((s) => s.type);

describe("configuration par défaut", () => {
  it("reprend la page simple : mêmes sections, même ordre, couleur de l'atelier", () => {
    const c = configParDefaut(PAGE);
    expect(types(c)).toEqual(["prestations", "disponibilites", "fidelite", "realisations", "infos"]);
    expect(c.sections.every((s) => s.visible)).toBe(true);
    expect(c.style.teinte).toBe("#A8325E");
    expect(c.entete.disposition).toBe("vitrine");
    expect(c.annonce.active).toBe(false);
  });

  it("garde la teinte Prestia si celle de l'atelier est illisible", () => {
    expect(configParDefaut({ ...PAGE, teinte: "rouge" }).style.teinte).toBe("#7A2E4D");
  });
});

describe("lecture sûre de la configuration", () => {
  it("un JSON vide ou invalide donne la configuration par défaut", () => {
    for (const brut of [null, undefined, "texte", 42, [], {}]) expect(lireConfig(brut, PAGE)).toEqual(configParDefaut(PAGE));
  });

  it("remplace les valeurs inconnues et tronque les textes", () => {
    const c = lireConfig(
      {
        style: { teinte: "javascript:alert(1)", fond: "noir", police: "comic", arrondis: "bizarre", densite: "x", fondAlterne: "oui" },
        entete: { disposition: "carrousel", titre: "T".repeat(500), bouton: "", accroche: 12 },
        annonce: { active: true, texte: "A".repeat(500), style: "clignotant" },
        sections: [],
      },
      PAGE,
    );
    expect(c.style).toEqual(configParDefaut(PAGE).style);
    expect(c.entete.disposition).toBe("vitrine");
    expect(c.entete.titre).toHaveLength(LIMITES.titreEntete);
    expect(c.entete.bouton).toBe("Réserver");
    expect(c.entete.accroche).toBe("");
    expect(c.annonce).toEqual({ active: true, texte: "A".repeat(LIMITES.annonce), style: "teinte" });
  });

  it("ignore les sections inconnues, garde chaque section native une seule fois", () => {
    const c = lireConfig(
      {
        sections: [
          { id: "a", type: "infos", visible: true },
          { id: "b", type: "html", contenu: "<script>" },
          { id: "c", type: "infos", visible: true, titre: "Doublon" },
          { id: "d", type: "texte", texte: "Bonjour", style: "citation" },
        ],
      },
      PAGE,
    );
    expect(c.sections.filter((s) => s.type === "infos")).toHaveLength(1);
    expect(types(c)).not.toContain("html");
    expect(c.sections.find((s) => s.type === "texte")).toMatchObject({ texte: "Bonjour", style: "citation" });
  });

  it("ajoute les sections natives manquantes (masquées), les prestations restent toujours visibles", () => {
    const c = lireConfig({ sections: [{ id: "x", type: "texte", texte: "Seul" }, { id: "p", type: "prestations", visible: false }] }, PAGE);
    for (const natif of NATIFS) expect(types(c)).toContain(natif);
    expect(c.sections.find((s) => s.type === "prestations")?.visible).toBe(true);
    expect(c.sections.find((s) => s.type === "infos")?.visible).toBe(false);
    expect(types(c).slice(0, 2)).toEqual(["texte", "prestations"]);
  });

  it("limite le nombre de sections, de questions, d'engagements et de liens", () => {
    const c = lireConfig(
      {
        sections: [
          { id: "f", type: "faq", questions: Array.from({ length: 30 }, (_, i) => ({ question: `Q${i}`, reponse: "R" })) },
          { id: "e", type: "engagements", points: Array.from({ length: 10 }, () => ({ icone: "fusee", titre: "T", texte: "" })) },
          { id: "l", type: "liens", liens: Array.from({ length: 10 }, () => ({ libelle: "L", url: "https://x.fr" })) },
          ...Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, type: "texte", texte: "" })),
        ],
      },
      PAGE,
    );
    expect(c.sections.length).toBeLessThanOrEqual(LIMITES.sections + NATIFS.length);
    const faq = c.sections.find((s) => s.type === "faq");
    const engagements = c.sections.find((s) => s.type === "engagements");
    const liens = c.sections.find((s) => s.type === "liens");
    expect(faq?.type === "faq" && faq.questions).toHaveLength(LIMITES.questions);
    expect(engagements?.type === "engagements" && engagements.points).toHaveLength(LIMITES.engagements);
    expect(engagements?.type === "engagements" && engagements.points[0].icone).toBe("coeur");
    expect(liens?.type === "liens" && liens.liens).toHaveLength(LIMITES.liens);
  });

  it("une liste de sections illisible redonne toutes les sections de la page simple", () => {
    const c = lireConfig({ style: { police: "playfair" }, sections: "rien" }, PAGE);
    expect(types(c)).toEqual(NATIFS);
    expect(c.sections.every((s) => s.visible)).toBe(true);
    expect(c.style.police).toBe("playfair");
  });

  it("rend unique un identifiant en double", () => {
    const c = lireConfig({ sections: [{ id: "x", type: "texte" }, { id: "x", type: "texte" }] }, PAGE);
    const ids = c.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("relire une configuration ne la change pas", () => {
    const c = lireConfig({ sections: [{ id: "t", type: "texte", texte: "Bonjour" }], style: { police: "playfair" } }, PAGE);
    expect(lireConfig(JSON.parse(JSON.stringify(c)), PAGE)).toEqual(c);
  });
});

describe("adresses des liens", () => {
  it("n'accepte que le web", () => {
    expect(urlSure("https://instagram.com/atelier")).toBe("https://instagram.com/atelier");
    expect(urlSure("instagram.com/atelier")).toBe("https://instagram.com/atelier");
    expect(urlSure("  http://atelier.fr ")).toBe("http://atelier.fr/");
    expect(urlSure("javascript:alert(1)")).toBeNull();
    expect(urlSure("data:text/html,<b>x</b>")).toBeNull();
    expect(urlSure("mailto:a@b.fr")).toBeNull();
    expect(urlSure("pas une adresse")).toBeNull();
    expect(urlSure("")).toBeNull();
  });
});

describe("opérations de l'éditeur", () => {
  const depart = configParDefaut(PAGE);

  it("déplace une section vers le haut, le bas, ou à une position précise", () => {
    expect(types(deplacerSection(depart, "infos", -1)).slice(-2)).toEqual(["infos", "realisations"]);
    expect(types(deplacerSection(depart, "prestations", -1))).toEqual(types(depart));
    expect(types(deplacerVers(depart, 4, 0))[0]).toBe("infos");
    expect(types(deplacerVers(depart, 0, 99)).at(-1)).toBe("prestations");
    expect(depart.sections[0].type).toBe("prestations"); // l'original n'est pas modifié
  });

  it("masque une section, sauf les prestations", () => {
    expect(basculerSection(depart, "infos").sections.find((s) => s.id === "infos")?.visible).toBe(false);
    expect(basculerSection(depart, "prestations").sections.find((s) => s.id === "prestations")?.visible).toBe(true);
  });

  it("ajoute une section libre après une autre, ou réaffiche une native", () => {
    const { config, id } = ajouterSection(depart, "faq", "prestations");
    expect(types(config)[1]).toBe("faq");
    expect(config.sections.find((s) => s.id === id)?.type).toBe("faq");

    const masquee = basculerSection(depart, "realisations");
    const reaffichee = ajouterSection(masquee, "realisations").config;
    expect(reaffichee.sections.filter((s) => s.type === "realisations")).toHaveLength(1);
    expect(reaffichee.sections.find((s) => s.type === "realisations")?.visible).toBe(true);
  });

  it("supprime et duplique seulement les sections libres", () => {
    const { config, id } = ajouterSection(depart, "texte");
    expect(supprimerSection(config, id).sections).toHaveLength(depart.sections.length);
    expect(supprimerSection(depart, "infos").sections).toHaveLength(depart.sections.length);
    const double = dupliquerSection(majSection(config, id, { titre: "Mon histoire" }), id);
    const copies = double.config.sections.filter((s) => s.titre === "Mon histoire");
    expect(copies).toHaveLength(2);
    expect(copies[0].id).not.toBe(copies[1].id);
    expect(dupliquerSection(depart, "infos").config).toBe(depart);
  });

  it("ne dépasse pas le nombre maximal de sections", () => {
    let c = depart;
    for (let i = 0; i < 30; i++) c = ajouterSection(c, "texte").config;
    expect(c.sections.length).toBe(LIMITES.sections);
  });

  it("modifier une section ne change ni son identifiant ni son type", () => {
    const c = majSection(depart, "infos", { titre: "Venir à l'atelier", id: "pirate", type: "texte" } as never);
    expect(c.sections.find((s) => s.id === "infos")).toMatchObject({ type: "infos", titre: "Venir à l'atelier" });
  });

  it("une ambiance change le style et la disposition de l'en-tête, pas les textes", () => {
    const avecTitre = { ...depart, entete: { ...depart.entete, titre: "Mon atelier" } };
    const petale = AMBIANCES.find((a) => a.id === "petale")!;
    const c = appliquerAmbiance(avecTitre, petale);
    expect(c.style).toEqual(petale.style);
    expect(c.entete).toMatchObject({ disposition: "centree", titre: "Mon atelier" });
  });
});

describe("affichage", () => {
  it("titres et noms de sections", () => {
    const [prestations] = configParDefaut(PAGE).sections;
    expect(titreSection(prestations)).toBe("Prestations");
    expect(titreSection({ ...prestations, titre: "  Ma carte  " })).toBe("Ma carte");
    expect(nomSection({ ...prestations, titre: "Ma carte" })).toBe("Prestations · Ma carte");
    expect(Object.values(CATALOGUE_SECTIONS).every((c) => c.libelle)).toBe(true);
  });

  it("repère une teinte trop claire pour des boutons à texte blanc", () => {
    expect(teinteLisible("#7A2E4D")).toBe(true);
    expect(teinteLisible("#F2E6E0")).toBe(false);
  });

  it("toutes les ambiances ont des boutons lisibles", () => {
    for (const a of AMBIANCES) expect(teinteLisible(a.style.teinte), a.nom).toBe(true);
  });

  it("charge seulement les polices que l'application n'a pas déjà", () => {
    expect(urlPolice("fraunces")).toBeNull();
    expect(urlPolice("dmsans")).toBeNull();
    expect(urlPolice("playfair")).toBe("https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&display=swap");
  });
});
