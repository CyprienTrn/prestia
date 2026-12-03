import { describe, expect, it } from "vitest";
import {
  HEURES_POSSIBLES,
  JOURS_SEMAINE,
  ajouterPause,
  decrireJours,
  depuisEnveloppe,
  dureeJour,
  dureeSemaine,
  enveloppe,
  erreurJour,
  heureCourte,
  horairesIdentiques,
  lireHorairesSemaine,
  memesHoraires,
  nomJour,
  plagesParJourDepuisJson,
  resumerPlages,
  resumerSemaine,
  retirerPause,
  versJson,
  versSemaineType,
  type HorairesSemaine,
} from "@/lib/horairesSemaine";

const h = (heure: number, minutes = 0) => heure * 60 + minutes;
const ENVELOPPE = { joursOuverts: [2, 3, 4, 5, 6], heureOuverture: 9, heureFermeture: 19 };

/** Semaine du mardi au samedi, 9 h – 19 h, sauf ce qui est précisé. */
function semaine(modifs: Partial<HorairesSemaine> = {}): HorairesSemaine {
  return { ...depuisEnveloppe(ENVELOPPE), ...modifs } as HorairesSemaine;
}

describe("constantes", () => {
  it("affiche la semaine du lundi au dimanche", () => {
    expect(JOURS_SEMAINE.map((j) => j.index)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(nomJour(0)).toBe("Dimanche");
    expect(nomJour(9)).toBe("");
  });

  it("propose les heures de 06:00 à 23:00 au quart d'heure", () => {
    expect(HEURES_POSSIBLES[0]).toBe(h(6));
    expect(HEURES_POSSIBLES.at(-1)).toBe(h(23));
    expect(HEURES_POSSIBLES[1] - HEURES_POSSIBLES[0]).toBe(15);
    expect(HEURES_POSSIBLES).toHaveLength(69);
  });
});

describe("depuisEnveloppe", () => {
  it("donne les mêmes horaires chaque jour et ferme les jours non travaillés", () => {
    const s = depuisEnveloppe(ENVELOPPE);
    expect(s[1]).toEqual({ ouvert: false, plages: [{ debut: h(9), fin: h(19) }] });
    expect(s[3]).toEqual({ ouvert: true, plages: [{ debut: h(9), fin: h(19) }] });
  });

  it("corrige une fermeture antérieure à l'ouverture", () => {
    const s = depuisEnveloppe({ joursOuverts: [1], heureOuverture: 20, heureFermeture: 8 });
    expect(s[1].plages).toEqual([{ debut: h(20), fin: h(21) }]);
  });
});

describe("lireHorairesSemaine", () => {
  it("lit le JSON jour par jour, pause comprise", () => {
    const s = lireHorairesSemaine(
      {
        "1": { ouvert: true, plages: [{ debut: "14:00", fin: "19:00" }, { debut: "09:00", fin: "12:30" }] },
        "6": { ouvert: true, plages: [{ debut: "09:00:00", fin: "16:00:00" }] },
      },
      ENVELOPPE,
    );
    // Plages triées, secondes ignorées.
    expect(s[1]).toEqual({ ouvert: true, plages: [{ debut: h(9), fin: h(12, 30) }, { debut: h(14), fin: h(19) }] });
    expect(s[6].plages).toEqual([{ debut: h(9), fin: h(16) }]);
    // Jour absent du JSON : l'enveloppe s'applique.
    expect(s[3]).toEqual({ ouvert: true, plages: [{ debut: h(9), fin: h(19) }] });
  });

  it("ignore les plages illisibles et garde au plus deux plages", () => {
    const s = lireHorairesSemaine(
      {
        "2": { ouvert: true, plages: [{ debut: "10:00", fin: "09:00" }, { debut: "abc", fin: "12:00" }] },
        "4": {
          ouvert: true,
          plages: [
            { debut: "08:00", fin: "10:00" },
            { debut: "11:00", fin: "12:00" },
            { debut: "13:00", fin: "14:00" },
          ],
        },
      },
      ENVELOPPE,
    );
    expect(s[2].plages).toEqual([{ debut: h(9), fin: h(19) }]);
    expect(s[4].plages).toHaveLength(2);
  });

  it("reprend l'enveloppe quand la colonne est vide ou mal formée", () => {
    const attendu = depuisEnveloppe(ENVELOPPE);
    expect(lireHorairesSemaine(null, ENVELOPPE)).toEqual(attendu);
    expect(lireHorairesSemaine([], ENVELOPPE)).toEqual(attendu);
    expect(lireHorairesSemaine("texte", ENVELOPPE)).toEqual(attendu);
  });

  it("ne considère un jour ouvert que si « ouvert » vaut true", () => {
    const s = lireHorairesSemaine({ "3": { ouvert: "oui", plages: [{ debut: "09:00", fin: "12:00" }] } }, ENVELOPPE);
    expect(s[3].ouvert).toBe(false);
    expect(s[3].plages).toEqual([{ debut: h(9), fin: h(12) }]);
  });
});

describe("conversions vers la base", () => {
  it("versJson puis lireHorairesSemaine redonne la même semaine", () => {
    const s = semaine({ 2: { ouvert: true, plages: [{ debut: h(9), fin: h(12, 30) }, { debut: h(14), fin: h(19) }] } });
    const json = versJson(s);
    expect(json["2"]).toEqual({ ouvert: true, plages: [{ debut: "09:00", fin: "12:30" }, { debut: "14:00", fin: "19:00" }] });
    expect(Object.keys(json)).toEqual(["0", "1", "2", "3", "4", "5", "6"]);
    expect(lireHorairesSemaine(json, ENVELOPPE)).toEqual(s);
  });

  it("enveloppe : jours ouverts triés, première ouverture et dernière fermeture arrondies vers l'extérieur", () => {
    const s = semaine({
      2: { ouvert: true, plages: [{ debut: h(8, 30), fin: h(12) }] },
      6: { ouvert: true, plages: [{ debut: h(10), fin: h(19, 15) }] },
      0: { ouvert: true, plages: [{ debut: h(10), fin: h(13) }] },
    });
    expect(enveloppe(s)).toEqual({ joursOuverts: [0, 2, 3, 4, 5, 6], heureOuverture: 8, heureFermeture: 20 });
  });

  it("enveloppe d'une semaine sans aucun jour ouvert", () => {
    const fermee = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((j) => [j, { ouvert: false, plages: [{ debut: h(9), fin: h(18) }] }]));
    expect(enveloppe(fermee)).toEqual({ joursOuverts: [], heureOuverture: 9, heureFermeture: 18 });
  });

  it("versSemaineType ne détaille que les jours ouverts", () => {
    const st = versSemaineType(semaine());
    expect(Object.keys(st.plagesParJour ?? {}).map(Number).sort()).toEqual([2, 3, 4, 5, 6]);
    expect(st.joursOuverts).toEqual([2, 3, 4, 5, 6]);
  });

  it("plagesParJourDepuisJson : page publique", () => {
    expect(plagesParJourDepuisJson(null)).toBeUndefined();
    expect(
      plagesParJourDepuisJson({
        "1": { ouvert: false, plages: [{ debut: "09:00", fin: "12:00" }] },
        "2": { ouvert: true, plages: [{ debut: "09:00", fin: "12:00" }] },
      }),
    ).toEqual({ 2: [{ debut: h(9), fin: h(12) }] });
  });
});

describe("calculs et contrôles", () => {
  it("durées d'un jour et de la semaine", () => {
    expect(dureeJour({ ouvert: true, plages: [{ debut: h(9), fin: h(12) }, { debut: h(13), fin: h(18) }] })).toBe(8 * 60);
    expect(dureeJour({ ouvert: false, plages: [{ debut: h(9), fin: h(12) }] })).toBe(0);
    expect(dureeSemaine(semaine())).toBe(5 * 10 * 60);
  });

  it("compare deux semaines sans tenir compte des plages des jours fermés", () => {
    const a = semaine();
    const b = semaine({ 1: { ouvert: false, plages: [{ debut: h(7), fin: h(8) }] } });
    expect(memesHoraires(a, b)).toBe(true);
    expect(memesHoraires(a, semaine({ 3: { ouvert: true, plages: [{ debut: h(10), fin: h(19) }] } }))).toBe(false);
  });

  it("détecte des horaires propres à chaque jour", () => {
    expect(horairesIdentiques(semaine())).toBe(true);
    expect(horairesIdentiques(semaine({ 6: { ouvert: true, plages: [{ debut: h(9), fin: h(16) }] } }))).toBe(false);
  });

  it("signale les incohérences d'un jour", () => {
    expect(erreurJour({ ouvert: false, plages: [] })).toBeNull();
    expect(erreurJour({ ouvert: true, plages: [] })).toMatch(/horaires/);
    expect(erreurJour({ ouvert: true, plages: [{ debut: h(12), fin: h(9) }] })).toMatch(/fermeture/);
    expect(erreurJour({ ouvert: true, plages: [{ debut: h(9), fin: h(12) }, { debut: h(11), fin: h(18) }] })).toMatch(/reprise/i);
    expect(erreurJour({ ouvert: true, plages: [{ debut: h(9), fin: h(12) }, { debut: h(14), fin: h(13) }] })).toMatch(/reprise/i);
    expect(erreurJour({ ouvert: true, plages: [{ debut: h(9), fin: h(12) }, { debut: h(13), fin: h(18) }] })).toBeNull();
  });

  it("ajoute une pause de 12:30 à 13:30 quand elle tient dans la journée", () => {
    expect(ajouterPause({ debut: h(9), fin: h(19) })).toEqual([
      { debut: h(9), fin: h(12, 30) },
      { debut: h(13, 30), fin: h(19) },
    ]);
  });

  it("place la pause au milieu quand midi ne convient pas", () => {
    // 14 h – 20 h : pause d'une heure centrée, au quart d'heure.
    expect(ajouterPause({ debut: h(14), fin: h(20) })).toEqual([
      { debut: h(14), fin: h(16, 30) },
      { debut: h(17, 30), fin: h(20) },
    ]);
  });

  it("ne coupe pas une journée de moins de deux heures", () => {
    expect(ajouterPause({ debut: h(9), fin: h(10, 30) })).toEqual([{ debut: h(9), fin: h(10, 30) }]);
  });

  it("retirer la pause rejoint les deux plages", () => {
    expect(retirerPause([{ debut: h(9), fin: h(12) }, { debut: h(14), fin: h(19) }])).toEqual([{ debut: h(9), fin: h(19) }]);
    expect(retirerPause([{ debut: h(9), fin: h(12) }])).toEqual([{ debut: h(9), fin: h(12) }]);
  });
});

describe("textes", () => {
  it("heures courtes et plages", () => {
    expect(heureCourte(h(9))).toBe("9 h");
    expect(heureCourte(h(9, 5))).toBe("9 h 05");
    expect(resumerPlages([{ debut: h(9), fin: h(12, 30) }, { debut: h(14), fin: h(19) }])).toBe("09:00 – 12:30, 14:00 – 19:00");
  });

  it("regroupe les jours consécutifs", () => {
    expect(decrireJours([2, 3, 4, 5, 6])).toBe("du mardi au samedi");
    expect(decrireJours([1, 3, 5])).toBe("le lundi, le mercredi et le vendredi");
    expect(decrireJours([1, 2])).toBe("le lundi et le mardi");
    expect(decrireJours([1, 2, 3, 5])).toBe("du lundi au mercredi et le vendredi");
    expect(decrireJours([6, 0])).toBe("le samedi et le dimanche");
  });

  it("résume la semaine", () => {
    expect(resumerSemaine(semaine())).toBe("Ouvert du mardi au samedi, de 09:00 à 19:00.");
    const avecPause = semaine(
      Object.fromEntries(
        [2, 3, 4, 5, 6].map((j) => [j, { ouvert: true, plages: [{ debut: h(9), fin: h(12) }, { debut: h(14), fin: h(19) }] }]),
      ),
    );
    expect(resumerSemaine(avecPause)).toBe("Ouvert du mardi au samedi, de 09:00 à 19:00, pause de 12:00 à 14:00.");
    expect(resumerSemaine(semaine({ 6: { ouvert: true, plages: [{ debut: h(9), fin: h(16) }] } }))).toMatch(/propres à chaque jour/);
    const fermee = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((j) => [j, { ouvert: false, plages: [{ debut: h(9), fin: h(18) }] }]));
    expect(resumerSemaine(fermee)).toMatch(/^Aucun jour d'ouverture/);
    const tous = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((j) => [j, { ouvert: true, plages: [{ debut: h(9), fin: h(18) }] }]));
    expect(resumerSemaine(tous)).toBe("Ouvert tous les jours, de 09:00 à 18:00.");
  });
});
