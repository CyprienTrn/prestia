import { describe, expect, it } from "vitest";
import {
  PALETTE_CARTES,
  PALIERS_DEFAUT,
  couleurTexte,
  formatUnites,
  palierActuel,
  palierSuivant,
  programmeParDefaut,
  prochaineRecompense,
  regleCumul,
  titreRecompense,
  versProgramme,
} from "@/lib/fideliteService";

const sansInsecables = (texte: string) => texte.replace(/[  ]/g, " ");

describe("unités", () => {
  it("points et tampons, au singulier et au pluriel", () => {
    expect(formatUnites(1, "points")).toBe("1 pt");
    expect(formatUnites(0, "points")).toBe("0 pt");
    expect(sansInsecables(formatUnites(1250, "points"))).toBe("1 250 pts");
    expect(formatUnites(1, "tampons")).toBe("1 tampon");
    expect(formatUnites(7, "tampons")).toBe("7 tampons");
  });
});

describe("intitulés des récompenses (identiques à fidelite_titre en SQL)", () => {
  it.each([
    [{ type: "remise_euros", valeur: 500, libelle: "", prestationNom: null }, "5 € de réduction"],
    [{ type: "remise_euros", valeur: 750, libelle: "", prestationNom: null }, "7,50 € de réduction"],
    [{ type: "remise_pourcent", valeur: 15, libelle: "", prestationNom: null }, "15 % de réduction"],
    [{ type: "prestation_offerte", valeur: 0, libelle: "", prestationNom: "Remplissage gel" }, "Prestation offerte : Remplissage gel"],
    [{ type: "prestation_offerte", valeur: 0, libelle: "", prestationNom: null }, "Prestation offerte : au choix"],
    [{ type: "option_offerte", valeur: 0, libelle: "Nail art", prestationNom: null }, "Option offerte : Nail art"],
    [{ type: "cadeau", valeur: 0, libelle: "Huile à cuticules", prestationNom: null }, "Huile à cuticules"],
    [{ type: "cadeau", valeur: 0, libelle: "", prestationNom: null }, "Cadeau"],
  ] as const)("%o → %s", (recompense, attendu) => {
    expect(sansInsecables(titreRecompense(recompense))).toBe(attendu);
  });
});

describe("règle de cumul", () => {
  const base = { mode: "points" as const, pointsParEuro: 1, pointsParVisite: 0, montantMinCentimes: 0, tamponsCarte: 10 };

  it("points par euro, par visite, ou les deux", () => {
    expect(regleCumul(base)).toBe("1 point par euro dépensé");
    expect(regleCumul({ ...base, pointsParEuro: 1.5 })).toBe("1,5 points par euro dépensé");
    expect(regleCumul({ ...base, pointsParVisite: 5 })).toBe("1 point par euro dépensé, + 5 points par visite");
    expect(regleCumul({ ...base, pointsParEuro: 0, pointsParVisite: 1 })).toBe("1 point par visite");
    expect(regleCumul({ ...base, pointsParEuro: 0 })).toBe("Points attribués selon la prestation");
  });

  it("tampons, avec ou sans montant minimum", () => {
    expect(regleCumul({ ...base, mode: "tampons" })).toBe("1 tampon par rendez-vous, carte de 10 cases");
    expect(sansInsecables(regleCumul({ ...base, mode: "tampons", montantMinCentimes: 4000, tamponsCarte: 8 }))).toBe(
      "1 tampon par rendez-vous dès 40 €, carte de 8 cases",
    );
  });
});

describe("paliers et prochaine récompense", () => {
  it("le palier dépend du cumul, quel que soit l'ordre de saisie", () => {
    const melanges = [PALIERS_DEFAUT[2], PALIERS_DEFAUT[0], PALIERS_DEFAUT[1]];
    expect(palierActuel(0, melanges)?.nom).toBe("Nude");
    expect(palierActuel(299, melanges)?.nom).toBe("Nude");
    expect(palierActuel(300, melanges)?.nom).toBe("Corail");
    expect(palierActuel(5000, melanges)?.nom).toBe("Prune");
    expect(palierSuivant(300, melanges)?.nom).toBe("Prune");
    expect(palierSuivant(800, melanges)).toBeNull();
    expect(palierActuel(10, [{ nom: "Or", seuil: 100, avantage: "" }])).toBeNull();
  });

  it("prochaine récompense non atteinte", () => {
    const recompenses = [{ seuil: 300 }, { seuil: 100 }, { seuil: 200 }];
    expect(prochaineRecompense(0, recompenses)?.seuil).toBe(100);
    expect(prochaineRecompense(100, recompenses)?.seuil).toBe(200);
    expect(prochaineRecompense(300, recompenses)).toBeNull();
  });
});

describe("couleurs de carte", () => {
  it("texte encre sur les teintes claires, blanc sur les foncées", () => {
    expect(couleurTexte("#E9D6CD")).toBe("#2A1A24");
    expect(couleurTexte("#7A2E4D")).toBe("#FFFFFF");
    expect(couleurTexte("#2A1A24")).toBe("#FFFFFF");
    expect(couleurTexte("#FFFFFF")).toBe("#2A1A24");
  });

  it("toutes les teintes proposées sont des couleurs hexadécimales valides pour la base", () => {
    for (const { valeur } of PALETTE_CARTES) expect(valeur).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});

describe("lecture du programme", () => {
  it("valeurs par défaut d'un programme pas encore créé", () => {
    const p = programmeParDefaut("pro-1");
    expect(p).toMatchObject({ proId: "pro-1", actif: false, mode: "points", pointsParEuro: 1, tamponsCarte: 10, existe: false });
    expect(p.dateDepart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("convertit une ligne de la base, nombres en texte compris", () => {
    const p = versProgramme(
      {
        actif: true,
        nom: "Club Atelier",
        mode: "tampons",
        points_par_euro: "1.50",
        points_par_visite: 5,
        tampons_carte: 8,
        montant_min_centimes: 4000,
        bonus_bienvenue: 20,
        expiration_mois: null,
        date_depart: "2026-01-01",
        couleur: "#47735C",
        motif: "paillettes",
        message: "Merci",
        paliers_actifs: true,
        paliers: [{ nom: "Or", seuil: "500", avantage: "Café offert" }],
      },
      "pro-1",
    );
    expect(p).toMatchObject({
      actif: true,
      mode: "tampons",
      pointsParEuro: 1.5,
      tamponsCarte: 8,
      montantMinCentimes: 4000,
      expirationMois: null,
      motif: "paillettes",
      paliers: [{ nom: "Or", seuil: 500, avantage: "Café offert" }],
      existe: true,
    });
  });

  it("reprend des valeurs sûres quand la ligne est incomplète", () => {
    const p = versProgramme({ motif: "inconnu", mode: "autre", paliers: "pas un tableau" }, "pro-1");
    expect(p.motif).toBe("capsules");
    expect(p.mode).toBe("points");
    expect(p.paliers).toEqual(PALIERS_DEFAUT);
    expect(p.pointsParEuro).toBe(1);
  });
});
