import { describe, expect, it } from "vitest";
import { COMPARATIF, TARIFS, economieAnnuelle, libellePeriode, parMois, prix } from "@/lib/abonnement";

describe("tarifs", () => {
  it("Signature coûte plus qu'Essentiel, à chaque période", () => {
    expect(TARIFS.signature.mensuel).toBeGreaterThan(TARIFS.essentiel.mensuel);
    expect(TARIFS.signature.annuel).toBeGreaterThan(TARIFS.essentiel.annuel);
  });

  it("l'année vaut dix mois (deux mois offerts)", () => {
    for (const t of Object.values(TARIFS)) expect(t.annuel).toBe(t.mensuel * 10);
  });

  it("équivalent mensuel et économie annuelle", () => {
    expect(parMois("signature")).toBeCloseTo(24.1667, 3);
    expect(economieAnnuelle("signature")).toBe(58);
    expect(economieAnnuelle("essentiel")).toBe(38);
  });
});

describe("affichage des prix", () => {
  it("sans centimes pour un montant rond, au centime sinon", () => {
    expect(prix(29)).toBe("29 €");
    expect(prix(290)).toBe("290 €");
    expect(prix(parMois("signature"))).toBe("24,17 €");
    expect(prix(1290)).toBe("1 290 €");
  });

  it("période en toutes lettres", () => {
    expect(libellePeriode("annuel")).toBe("à l'année");
    expect(libellePeriode("mensuel")).toBe("au mois");
  });

  it("le comparatif met Signature au moins au niveau d'Essentiel sur chaque ligne", () => {
    for (const ligne of COMPARATIF) expect(ligne.signature).not.toBe(false);
  });
});
