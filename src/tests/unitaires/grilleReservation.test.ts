import { describe, expect, it } from "vitest";
import {
  APPARITIONS,
  COULEURS_GRILLE,
  EMPLACEMENTS,
  FONDS_GRILLE,
  FORMES_CRENEAUX,
  GRILLE_DEFAUT,
  MODELES_GRILLE,
  PRESENTATIONS_JOURS,
  REGROUPEMENTS,
  SURVOLS,
  appliquerModele,
  boutonGrille,
  couleurGrille,
  groupesCreneaux,
  joursExemple,
  limiteCreneaux,
  lireGrille,
  modeleActif,
  niveauJour,
  premierCreneau,
  presentationJours,
  presqueComplet,
  titreGrille,
} from "@/lib/grilleReservation";
import { AVANTAGES_SIGNATURE, configParDefaut, lireConfig } from "@/lib/pageSignature";
import { COMPARATIF } from "@/lib/abonnement";
import { libelleJourProche, lienReservation } from "@/lib/reservation";
import { aujourdhuiIso, dateDepuisIso, decalerJour } from "@/lib/exceptionsPlanningService";

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "", teinte: "#7A2E4D" };

describe("lireGrille", () => {
  it("donne la grille d'origine sans réglage", () => {
    expect(lireGrille(undefined)).toEqual(GRILLE_DEFAUT);
    expect(lireGrille(null)).toEqual(GRILLE_DEFAUT);
    expect(lireGrille("texte")).toEqual(GRILLE_DEFAUT);
    expect(lireGrille([1, 2])).toEqual(GRILLE_DEFAUT);
  });

  it("garde les réglages valides", () => {
    const g = {
      ...GRILLE_DEFAUT,
      emplacement: "section",
      cote: "gauche",
      fixe: false,
      jours: "liste",
      nbJours: "7",
      forme: "pilule",
      colonnes: "4",
      regroupement: "journee",
      nombre: "tous",
      couleur: "perso",
      couleurPerso: "#47735C",
      fond: "sombre",
      survol: "lueur",
      apparition: "cascade",
      plusTot: true,
      dernieresPlaces: true,
      remplissage: true,
      titre: "Mes créneaux",
      bouton: "Je réserve",
      message: "À bientôt",
      recap: false,
      annulation: false,
      ecrire: false,
    };
    expect(lireGrille(g)).toEqual(g);
  });

  it("remplace les valeurs inconnues et tronque les textes", () => {
    const g = lireGrille({
      emplacement: "plafond",
      forme: "étoile",
      colonnes: 3,
      nbJours: "30",
      couleurPerso: "rouge",
      fond: "<script>",
      fixe: "oui",
      titre: "T".repeat(200),
      bouton: "B".repeat(200),
      message: "M".repeat(500),
    });
    expect(g.emplacement).toBe("panneau");
    expect(g.forme).toBe("contour");
    expect(g.colonnes).toBe("3");
    expect(g.nbJours).toBe("14");
    expect(g.couleurPerso).toBe(GRILLE_DEFAUT.couleurPerso);
    expect(g.fond).toBe("blanc");
    expect(g.fixe).toBe(true);
    expect(g.titre).toHaveLength(50);
    expect(g.bouton).toHaveLength(30);
    expect(g.message).toHaveLength(160);
  });

  it("met la couleur sur mesure en majuscules", () => {
    expect(lireGrille({ couleurPerso: "#a8325e" }).couleurPerso).toBe("#A8325E");
  });
});

describe("Configuration Signature", () => {
  it("une configuration neuve a la grille d'origine", () => {
    expect(configParDefaut(CONTEXTE).grille).toEqual(GRILLE_DEFAUT);
  });

  it("une page enregistrée avant ce réglage garde la grille d'origine", () => {
    const ancienne = { ...configParDefaut(CONTEXTE) } as Record<string, unknown>;
    delete ancienne.grille;
    expect(lireConfig(ancienne, CONTEXTE).grille).toEqual(GRILLE_DEFAUT);
  });

  it("relit la grille enregistrée, même sans liste de sections lisible", () => {
    const brut = { ...configParDefaut(CONTEXTE), grille: { fond: "sombre", jours: "liste" } };
    expect(lireConfig(brut, CONTEXTE).grille).toMatchObject({ fond: "sombre", jours: "liste" });
    expect(lireConfig({ ...brut, sections: "abîmé" }, CONTEXTE).grille).toMatchObject({ fond: "sombre", jours: "liste" });
  });

  it("présente la grille parmi les avantages de Signature", () => {
    expect(AVANTAGES_SIGNATURE.some((a) => a.titre === "Grille de réservation à votre style")).toBe(true);
    expect(COMPARATIF.find((l) => l.libelle === "Grille de réservation à votre style")).toEqual({
      libelle: "Grille de réservation à votre style",
      essentiel: false,
      signature: true,
    });
  });
});

describe("Modèles", () => {
  it("ont des identifiants uniques, et la grille d'origine est le modèle Classique", () => {
    expect(new Set(MODELES_GRILLE.map((m) => m.id)).size).toBe(MODELES_GRILLE.length);
    expect(modeleActif(GRILLE_DEFAUT)).toBe("classique");
  });

  it("chaque modèle appliqué est reconnu", () => {
    for (const m of MODELES_GRILLE) expect(modeleActif(appliquerModele(GRILLE_DEFAUT, m))).toBe(m.id);
  });

  it("gardent l'emplacement, la couleur et les textes", () => {
    const perso = { ...GRILLE_DEFAUT, emplacement: "section" as const, couleur: "perso" as const, titre: "Mes créneaux", bouton: "Je réserve", message: "Merci" };
    const nuit = MODELES_GRILLE.find((m) => m.id === "nuit")!;
    const g = appliquerModele(perso, nuit);
    expect(g).toMatchObject({ emplacement: "section", couleur: "perso", titre: "Mes créneaux", bouton: "Je réserve", message: "Merci", fond: "sombre" });
  });

  it("un réglage modifié à la main ne correspond plus à aucun modèle", () => {
    expect(modeleActif({ ...GRILLE_DEFAUT, survol: "lueur" })).toBeUndefined();
  });

  it("les libellés n'ont pas de point d'exclamation", () => {
    const textes = [
      ...MODELES_GRILLE.flatMap((m) => [m.nom, m.description]),
      ...[EMPLACEMENTS, PRESENTATIONS_JOURS, FORMES_CRENEAUX, REGROUPEMENTS, COULEURS_GRILLE, FONDS_GRILLE, SURVOLS, APPARITIONS].flatMap((c) =>
        c.flatMap((o) => [o.libelle, o.description ?? ""]),
      ),
    ];
    for (const t of textes) expect(t).not.toMatch(/!/);
  });
});

describe("Affichage", () => {
  const couleurs = { principale: "#7A2E4D", accent: "#B08D57" };

  it("choisit la couleur de la grille", () => {
    expect(couleurGrille(GRILLE_DEFAUT, couleurs)).toBe("#7A2E4D");
    expect(couleurGrille({ ...GRILLE_DEFAUT, couleur: "accent" }, couleurs)).toBe("#B08D57");
    expect(couleurGrille({ ...GRILLE_DEFAUT, couleur: "perso", couleurPerso: "#47735C" }, couleurs)).toBe("#47735C");
  });

  it("donne les textes par défaut quand rien n'est saisi", () => {
    expect(titreGrille(GRILLE_DEFAUT)).toBe("Prochaines disponibilités");
    expect(boutonGrille({ ...GRILLE_DEFAUT, bouton: "   " })).toBe("Choisir un créneau");
    expect(titreGrille({ ...GRILLE_DEFAUT, titre: " Mes créneaux " })).toBe("Mes créneaux");
  });

  it("présente les jours selon l'écran par défaut", () => {
    expect(presentationJours(GRILLE_DEFAUT, "panneau")).toBe("semaine");
    expect(presentationJours(GRILLE_DEFAUT, "section")).toBe("bandeau");
    expect(presentationJours({ ...GRILLE_DEFAUT, jours: "liste" }, "panneau")).toBe("liste");
  });

  it("limite le nombre de créneaux comme avant par défaut", () => {
    expect(limiteCreneaux(GRILLE_DEFAUT, "panneau")).toBe(6);
    expect(limiteCreneaux(GRILLE_DEFAUT, "section")).toBe(8);
    expect(limiteCreneaux({ ...GRILLE_DEFAUT, nombre: "4" }, "section")).toBe(4);
    expect(limiteCreneaux({ ...GRILLE_DEFAUT, nombre: "tous" }, "panneau")).toBe(Infinity);
  });

  it("range les créneaux par moment de la journée", () => {
    const creneaux = [540, 690, 720, 900, 1080, 1140];
    expect(groupesCreneaux(creneaux, "moments")).toEqual([
      { titre: "Matin", liste: [540, 690] },
      { titre: "Après-midi", liste: [720, 900, 1080, 1140] },
    ]);
    expect(groupesCreneaux(creneaux, "journee")).toEqual([
      { titre: "Matin", liste: [540, 690] },
      { titre: "Après-midi", liste: [720, 900] },
      { titre: "Soirée", liste: [1080, 1140] },
    ]);
    expect(groupesCreneaux(creneaux, "continu")).toEqual([{ titre: null, liste: creneaux }]);
    expect(groupesCreneaux([900], "journee")).toEqual([{ titre: "Après-midi", liste: [900] }]);
  });

  it("mesure le remplissage d'une journée", () => {
    expect([0, 1, 3, 4, 7, 8, 20].map(niveauJour)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect([0, 1, 3, 4].map(presqueComplet)).toEqual([false, true, true, false]);
  });

  it("trouve le créneau le plus proche", () => {
    const jours = [
      { iso: "2026-12-01", creneaux: [] },
      { iso: "2026-12-02", creneaux: [900, 600, 720] },
      { iso: "2026-12-03", creneaux: [540] },
    ];
    expect(premierCreneau(jours)).toEqual({ iso: "2026-12-02", minutes: 600 });
    expect(premierCreneau([{ iso: "2026-12-01", creneaux: [] }])).toBeNull();
  });
});

describe("Exemple de l'éditeur", () => {
  it("couvre deux semaines, fermé le dimanche et le lundi", () => {
    const jours = joursExemple("2026-11-24");
    expect(jours).toHaveLength(14);
    expect(jours[0].iso).toBe("2026-11-24");
    for (const j of jours) {
      const jour = dateDepuisIso(j.iso).getDay();
      if (jour === 0 || jour === 1) expect(j.creneaux).toEqual([]);
      else expect(j.creneaux.length).toBeGreaterThan(0);
    }
    expect(jours.some((j) => presqueComplet(j.creneaux.length))).toBe(true);
    expect(jours.some((j) => j.creneaux.some((m) => m >= 18 * 60))).toBe(true);
  });
});

describe("Utilitaires de réservation", () => {
  it("construit le lien vers le parcours de réservation", () => {
    expect(lienReservation("atelier-cyp", "p1")).toBe("/pros/atelier-cyp/reserver?prestation=p1");
    expect(lienReservation("atelier-cyp", "p1", new Date("2026-12-01T09:30:00Z"))).toBe(
      "/pros/atelier-cyp/reserver?prestation=p1&creneau=2026-12-01T09%3A30%3A00.000Z",
    );
  });

  it("nomme les jours proches", () => {
    const aujourdhui = aujourdhuiIso();
    expect(libelleJourProche(aujourdhui)).toBe("Aujourd'hui");
    expect(libelleJourProche(decalerJour(aujourdhui, 1))).toBe("Demain");
    expect(libelleJourProche("2030-12-05")).toBe("Jeudi 5 décembre");
  });
});
