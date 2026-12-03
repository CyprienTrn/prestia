import { describe, expect, it } from "vitest";
import { creneauxDuJour, prochainsJours, type ReglesCreneaux } from "@/lib/disponibilites";
import {
  dateDepuisIso,
  decalerJour,
  horairesDuJour,
  jourIso,
  nbJours,
  plagesHabituelles,
  versHeure,
  versMinutes,
  type ExceptionPlanning,
  type SemaineType,
} from "@/lib/exceptionsPlanningService";

const h = (heure: number, minutes = 0) => heure * 60 + minutes;

/** Du mardi au samedi 9 h – 19 h ; le samedi 9 h – 12 h 30 puis 14 h – 17 h. */
const SEMAINE: SemaineType = {
  joursOuverts: [2, 3, 4, 5, 6],
  heureOuverture: 9,
  heureFermeture: 19,
  plagesParJour: {
    6: [
      { debut: h(9), fin: h(12, 30) },
      { debut: h(14), fin: h(17) },
    ],
  },
};

// Semaine de référence : lundi 23 novembre 2026 → dimanche 29 novembre 2026.
const LUNDI = "2026-11-23";
const MARDI = "2026-11-24";
const SAMEDI = "2026-11-28";

let compteur = 0;
function exception(e: Partial<ExceptionPlanning> & Pick<ExceptionPlanning, "type" | "dateDebut">): ExceptionPlanning {
  compteur++;
  return { id: `e${compteur}`, dateFin: e.dateDebut, heureDebut: null, heureFin: null, motif: "", ...e };
}

describe("dates", () => {
  it("convertit les jours et les heures", () => {
    expect(jourIso(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dateDepuisIso("2026-11-24", "14:30").getHours()).toBe(14);
    expect(decalerJour("2026-12-31", 1)).toBe("2027-01-01");
    expect(decalerJour("2026-03-01", -1)).toBe("2026-02-28");
    expect(nbJours("2026-11-24", "2026-11-24")).toBe(1);
    expect(nbJours("2026-10-24", "2026-10-26")).toBe(3); // passage à l'heure d'hiver compris
    expect(versMinutes("09:45")).toBe(h(9, 45));
    expect(versHeure(h(9, 5))).toBe("09:05");
  });
});

describe("plagesHabituelles", () => {
  it("utilise le détail du jour quand il existe, l'enveloppe sinon", () => {
    expect(plagesHabituelles(SEMAINE, 6)).toEqual(SEMAINE.plagesParJour![6]);
    expect(plagesHabituelles(SEMAINE, 3)).toEqual([{ debut: h(9), fin: h(19) }]);
    expect(plagesHabituelles(SEMAINE, 1)).toEqual([]);
  });

  it("renvoie des copies : modifier le résultat ne touche pas la semaine", () => {
    const plages = plagesHabituelles(SEMAINE, 6);
    plages[0].debut = 0;
    expect(SEMAINE.plagesParJour![6]![0].debut).toBe(h(9));
  });
});

describe("horairesDuJour", () => {
  it("jour habituel ouvert ou fermé", () => {
    expect(horairesDuJour(MARDI, SEMAINE, [])).toEqual({ etat: "ouvert", plages: [{ debut: h(9), fin: h(19) }], exceptions: [] });
    expect(horairesDuJour(LUNDI, SEMAINE, []).etat).toBe("ferme");
  });

  it("les congés ferment tous les jours de la période", () => {
    const conges = exception({ type: "conges", dateDebut: MARDI, dateFin: "2026-11-26" });
    expect(horairesDuJour("2026-11-25", SEMAINE, [conges])).toMatchObject({ etat: "conges", plages: [] });
    expect(horairesDuJour("2026-11-27", SEMAINE, [conges]).etat).toBe("ouvert");
  });

  it("une fermeture partielle retire une partie de la journée", () => {
    const rdvMedecin = exception({ type: "fermeture", dateDebut: MARDI, heureDebut: "11:00", heureFin: "13:00" });
    expect(horairesDuJour(MARDI, SEMAINE, [rdvMedecin])).toMatchObject({
      etat: "partiel",
      plages: [
        { debut: h(9), fin: h(11) },
        { debut: h(13), fin: h(19) },
      ],
    });
  });

  it("une fermeture sur la journée entière ferme le jour", () => {
    expect(horairesDuJour(MARDI, SEMAINE, [exception({ type: "fermeture", dateDebut: MARDI })]).etat).toBe("fermeture");
  });

  it("une ouverture exceptionnelle remplace les horaires, même un jour fermé", () => {
    const ouverture = exception({ type: "ouverture", dateDebut: LUNDI, heureDebut: "10:00", heureFin: "16:00" });
    expect(horairesDuJour(LUNDI, SEMAINE, [ouverture])).toMatchObject({ etat: "exceptionnel", plages: [{ debut: h(10), fin: h(16) }] });
  });

  it("une fermeture l'emporte sur une ouverture le même jour", () => {
    const ouverture = exception({ type: "ouverture", dateDebut: LUNDI, heureDebut: "10:00", heureFin: "16:00" });
    const fermeture = exception({ type: "fermeture", dateDebut: LUNDI });
    expect(horairesDuJour(LUNDI, SEMAINE, [ouverture, fermeture]).etat).toBe("fermeture");
  });

  it("la pause du samedi est respectée", () => {
    expect(horairesDuJour(SAMEDI, SEMAINE, []).plages).toEqual(SEMAINE.plagesParJour![6]);
  });
});

describe("créneaux libres", () => {
  const regles = (modifs: Partial<ReglesCreneaux> = {}): ReglesCreneaux => ({
    semaine: SEMAINE,
    exceptions: [],
    occupes: [],
    dureeMinutes: 60,
    pauseMinutes: 0,
    battementMinutes: 0,
    pasMinutes: 30,
    delaiMinHeures: 0,
    horizonJours: 60,
    ...modifs,
  });
  const maintenant = new Date(2026, 10, 22, 8, 0); // dimanche 22 novembre, 8 h

  it("propose des débuts au pas choisi, prestation comprise dans la plage", () => {
    const creneaux = creneauxDuJour(MARDI, regles(), maintenant);
    expect(creneaux[0]).toBe(h(9));
    expect(creneaux.at(-1)).toBe(h(18));
    expect(creneaux).toHaveLength(19);
  });

  it("aucun créneau un jour fermé ou en congés", () => {
    expect(creneauxDuJour(LUNDI, regles(), maintenant)).toEqual([]);
    expect(creneauxDuJour(MARDI, regles({ exceptions: [exception({ type: "conges", dateDebut: MARDI })] }), maintenant)).toEqual([]);
  });

  it("évite les rendez-vous existants, battement compris", () => {
    const occupe = { debut: dateDepuisIso(MARDI, "10:00").toISOString(), fin: dateDepuisIso(MARDI, "11:00").toISOString() };
    const creneaux = creneauxDuJour(MARDI, regles({ occupes: [occupe], battementMinutes: 15 }), maintenant);
    // 9:00 + 60 min + 15 min de battement déborde sur 10:00 ; 11:00 tombe dans le battement du rendez-vous.
    expect(creneaux).not.toContain(h(9));
    expect(creneaux).not.toContain(h(10));
    expect(creneaux).not.toContain(h(11));
    expect(creneaux).toContain(h(11, 30));
  });

  it("respecte la pause du samedi", () => {
    const creneaux = creneauxDuJour(SAMEDI, regles(), maintenant);
    expect(creneaux).toContain(h(11, 30));
    expect(creneaux).not.toContain(h(12));
    expect(creneaux).not.toContain(h(13));
    expect(creneaux).toContain(h(14));
    expect(creneaux.at(-1)).toBe(h(16));
  });

  it("applique le délai minimum avant réservation", () => {
    const mardiMidi = new Date(2026, 10, 24, 12, 0);
    const creneaux = creneauxDuJour(MARDI, regles({ delaiMinHeures: 2 }), mardiMidi);
    expect(creneaux[0]).toBe(h(14));
  });

  it("ne propose rien au-delà de l'horizon de réservation", () => {
    expect(creneauxDuJour(MARDI, regles({ horizonJours: 1 }), maintenant)).toEqual([]);
  });

  it("prochainsJours part d'aujourd'hui", () => {
    const jours = prochainsJours(regles(), 3, maintenant);
    expect(jours.map((j) => j.iso)).toEqual(["2026-11-22", LUNDI, MARDI]);
    expect(jours[2].creneaux.length).toBeGreaterThan(0);
  });
});
