import { describe, expect, it } from "vitest";
import {
  brouillonDepuis,
  brouillonVide,
  dateSaisie,
  estModifiable,
  finDepuisSaisie,
  libelleBadge,
  libelleFin,
  libellePeriode,
  libelleRemise,
  lireValeur,
  meilleurePromotion,
  remise,
  statutPromotion,
  validerPromotion,
  versPromotion,
  type BrouillonPromotion,
  type Promotion,
} from "@/lib/promotions";

// Lundi 23 novembre 2026, 10 h (heure locale).
const MAINTENANT = new Date(2026, 10, 23, 10, 0);
const minuit = (a: number, m: number, j: number) => new Date(a, m - 1, j).toISOString();

const promo = (modif: Partial<Promotion> = {}): Promotion => ({
  id: "p1",
  motif: "Noël",
  type: "pourcentage",
  valeur: 20,
  toutesPrestations: true,
  prestations: [],
  debut: minuit(2026, 11, 20),
  fin: minuit(2027, 1, 1),
  arreteeLe: null,
  creeeLe: minuit(2026, 11, 19),
  ...modif,
});

const CARTE = [
  { id: "pose", nom: "Pose complète gel", prixCentimes: 5500 },
  { id: "manucure", nom: "Manucure", prixCentimes: 2000 },
];

describe("remise", () => {
  it("pourcentage arrondi au centime, montant plafonné au prix", () => {
    expect(remise(5500, "pourcentage", 20)).toBe(1100);
    expect(remise(3333, "pourcentage", 15)).toBe(500);
    expect(remise(5500, "montant", 800)).toBe(800);
    expect(remise(2000, "montant", 5000)).toBe(2000);
    expect(remise(0, "pourcentage", 50)).toBe(0);
  });
});

describe("statut", () => {
  it("programmée, en cours, terminée, arrêtée", () => {
    expect(statutPromotion(promo({ debut: minuit(2026, 12, 1) }), MAINTENANT)).toBe("programmee");
    expect(statutPromotion(promo(), MAINTENANT)).toBe("en-cours");
    expect(statutPromotion(promo({ fin: minuit(2026, 11, 23) }), MAINTENANT)).toBe("terminee");
    expect(statutPromotion(promo({ arreteeLe: minuit(2026, 11, 22) }), MAINTENANT)).toBe("arretee");
    expect(statutPromotion(promo({ fin: null }), MAINTENANT)).toBe("en-cours");
  });

  it("seules les promotions programmées ou en cours se modifient", () => {
    expect(estModifiable(promo(), MAINTENANT)).toBe(true);
    expect(estModifiable(promo({ debut: minuit(2026, 12, 1) }), MAINTENANT)).toBe(true);
    expect(estModifiable(promo({ arreteeLe: minuit(2026, 11, 22) }), MAINTENANT)).toBe(false);
  });
});

describe("meilleure promotion", () => {
  it("la plus forte remise s'applique, sans cumul", () => {
    const promos = [promo(), promo({ id: "p2", motif: "Spécial pose", type: "montant", valeur: 1500, toutesPrestations: false, prestations: ["pose"] })];
    expect(meilleurePromotion({ id: "pose", prixCentimes: 5500 }, promos, MAINTENANT)).toEqual({
      prixInitialCentimes: 5500,
      prixCentimes: 4000,
      motif: "Spécial pose",
      type: "montant",
      valeur: 1500,
      fin: minuit(2027, 1, 1),
    });
    expect(meilleurePromotion({ id: "manucure", prixCentimes: 2000 }, promos, MAINTENANT)?.motif).toBe("Noël");
  });

  it("à remise égale, celle qui finit le plus tôt", () => {
    const promos = [promo({ id: "a", motif: "Longue", fin: null }), promo({ id: "b", motif: "Courte", fin: minuit(2026, 11, 30) })];
    expect(meilleurePromotion({ id: "pose", prixCentimes: 5500 }, promos, MAINTENANT)?.motif).toBe("Courte");
  });

  it("ignore les promotions hors période, arrêtées ou hors sélection", () => {
    const promos = [
      promo({ debut: minuit(2026, 12, 1) }),
      promo({ arreteeLe: minuit(2026, 11, 22) }),
      promo({ toutesPrestations: false, prestations: ["manucure"] }),
    ];
    expect(meilleurePromotion({ id: "pose", prixCentimes: 5500 }, promos, MAINTENANT)).toBeNull();
  });
});

describe("libellés", () => {
  it("remise, fin et badge", () => {
    expect(libelleRemise("pourcentage", 20)).toBe("−20 %");
    expect(libelleRemise("montant", 750)).toBe("−7,50 €");
    expect(libelleRemise("montant", 1000)).toBe("−10 €");
    // La fin est exclusive (minuit du 1er janvier) : le dernier jour affiché est le 31 décembre.
    expect(libelleFin(minuit(2027, 1, 1))).toBe("jusqu'au 31 déc.");
    expect(libelleFin(null)).toBeNull();
    expect(libelleBadge({ motif: "Noël", type: "pourcentage", valeur: 20, fin: minuit(2027, 1, 1) })).toBe("Noël −20 % · jusqu'au 31 déc.");
    expect(libelleBadge({ motif: "Lancement", type: "montant", valeur: 500, fin: null })).toBe("Lancement −5 €");
  });

  it("période selon le statut", () => {
    expect(libellePeriode(promo(), MAINTENANT)).toBe("Jusqu'au 31 déc. 2026 inclus");
    expect(libellePeriode(promo({ fin: null }), MAINTENANT)).toBe("Sans date de fin, jusqu'à ce que vous l'arrêtiez");
    expect(libellePeriode(promo({ debut: minuit(2026, 12, 1) }), MAINTENANT)).toBe("Du 1 déc. 2026 au 31 déc. 2026");
    expect(libellePeriode(promo({ arreteeLe: minuit(2026, 11, 22) }), MAINTENANT)).toBe("Arrêtée le 22 nov. 2026");
  });
});

describe("saisie", () => {
  const valide = (modif: Partial<BrouillonPromotion> = {}): BrouillonPromotion => ({
    motif: "Noël",
    type: "pourcentage",
    valeur: "20",
    toutesPrestations: true,
    prestations: [],
    debut: "2026-11-23",
    fin: "2026-12-31",
    sansFin: false,
    ...modif,
  });

  it("lit un pourcentage entier ou un montant en euros", () => {
    expect(lireValeur("pourcentage", "20")).toBe(20);
    expect(lireValeur("pourcentage", "12,5")).toBeNull();
    expect(lireValeur("montant", "7,50")).toBe(750);
    expect(lireValeur("montant", "5 €")).toBe(500);
    expect(lireValeur("montant", "abc")).toBeNull();
  });

  it("accepte une saisie complète", () => {
    expect(validerPromotion(valide(), CARTE, { maintenant: MAINTENANT })).toEqual({});
    expect(validerPromotion(valide({ sansFin: true, fin: "" }), CARTE, { maintenant: MAINTENANT })).toEqual({});
  });

  it("signale chaque erreur", () => {
    const v = (modif: Partial<BrouillonPromotion>) => validerPromotion(valide(modif), CARTE, { maintenant: MAINTENANT });
    expect(v({ motif: " " }).motif).toBe("Indiquez le motif, par exemple Noël.");
    expect(v({ valeur: "95" }).valeur).toBe("90 % au plus.");
    expect(v({ valeur: "" }).valeur).toMatch(/pourcentage entier/);
    expect(v({ type: "montant", valeur: "20" }).valeur).toBe("Ce montant rendrait « Manucure » gratuite : choisissez un montant plus petit ou retirez-la.");
    expect(v({ type: "montant", valeur: "20", toutesPrestations: false, prestations: ["pose"] }).valeur).toBeUndefined();
    expect(v({ toutesPrestations: false, prestations: [] }).prestations).toBe("Choisissez au moins une prestation.");
    expect(v({ debut: "2026-11-22" }).debut).toBe("La promotion ne peut pas commencer dans le passé.");
    expect(v({ debut: "2026-12-10", fin: "2026-12-01" }).fin).toBe("La fin doit venir après le début.");
  });

  it("une promotion en cours garde son début, mais sa fin ne peut pas être déjà passée", () => {
    const enCours = { maintenant: MAINTENANT, debutDejaPasse: true };
    expect(validerPromotion(valide({ debut: "2026-11-20" }), CARTE, enCours)).toEqual({});
    expect(validerPromotion(valide({ debut: "2026-11-20", fin: "2026-11-22" }), CARTE, enCours).fin).toBe("La date de fin est déjà passée.");
  });

  it("un début aujourd'hui démarre tout de suite ; la fin tombe à minuit après le dernier jour", () => {
    const s = versPromotion(valide(), MAINTENANT);
    expect(s.debut).toBe(MAINTENANT.toISOString());
    expect(s.fin).toBe(minuit(2027, 1, 1));
    expect(versPromotion(valide({ debut: "2026-12-01" }), MAINTENANT).debut).toBe(minuit(2026, 12, 1));
    expect(versPromotion(valide({ sansFin: true }), MAINTENANT).fin).toBeNull();
    expect(versPromotion(valide({ toutesPrestations: true, prestations: ["pose"] }), MAINTENANT).prestations).toEqual([]);
  });

  it("une date effacée ou incomplète ne fait pas planter l'aperçu", () => {
    expect(finDepuisSaisie("")).toBeNull();
    expect(finDepuisSaisie("2026-1")).toBeNull();
    expect(finDepuisSaisie("2026-12-31")).toBe(minuit(2027, 1, 1));
  });

  it("relire une promotion redonne la saisie de départ", () => {
    const b = brouillonDepuis(promo({ type: "montant", valeur: 750, toutesPrestations: false, prestations: ["pose"] }));
    expect(b).toMatchObject({ motif: "Noël", type: "montant", valeur: "7,5", toutesPrestations: false, prestations: ["pose"], debut: "2026-11-20", fin: "2026-12-31", sansFin: false });
    expect(lireValeur("montant", b.valeur)).toBe(750);
  });

  it("une nouvelle promotion commence aujourd'hui, pour une semaine", () => {
    const b = brouillonVide(MAINTENANT);
    expect(b.debut).toBe(dateSaisie(MAINTENANT));
    expect(b.fin).toBe("2026-11-29");
  });
});
