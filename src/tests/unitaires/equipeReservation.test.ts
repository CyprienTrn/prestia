import { describe, expect, it } from "vitest";
import { semaineDepuisJson } from "@/lib/horairesSemaine";
import { versPage, type PagePublique, type PersonneEquipe, type PrestationPublique } from "@/lib/pagePubliqueService";
import { joursPour, personnesPour, reglesDePersonne, reglesPour } from "@/lib/reservation";
import { parametresReservation, rendezVousConfirme } from "@/lib/reservationService";

const MANUCURE: PrestationPublique = {
  id: "manucure",
  nom: "Manucure",
  description: "",
  dureeMinutes: 60,
  prixCentimes: 2500,
  pauseMinutes: 0,
  categorie: null,
  acompteType: "aucun",
  acompteValeur: 0,
  options: [],
};
const POSE: PrestationPublique = { ...MANUCURE, id: "pose", nom: "Pose gel", dureeMinutes: 90 };

const jourSemaine = (debut: string, fin: string) =>
  Object.fromEntries(Array.from({ length: 7 }, (_, j) => [String(j), { ouvert: true, plages: [{ debut, fin }] }]));

const CYP: PersonneEquipe = { id: "cyp", prenom: "Cyp", couleur: "#7A2E4D", titulaire: true, toutesPrestations: true, prestations: [], semaine: null };
const LEA: PersonneEquipe = { ...CYP, id: "lea", prenom: "Léa", titulaire: false, semaine: semaineDepuisJson(jourSemaine("13:00", "19:00")) };
const MAE: PersonneEquipe = { ...CYP, id: "mae", prenom: "Maé", titulaire: false, toutesPrestations: false, prestations: ["manucure"] };

// Lundi 23 novembre 2026, 8 h : on regarde le lendemain (mardi 24).
const maintenant = new Date(2026, 10, 23, 8, 0);
const demain = (heure: string) => new Date(`2026-11-24T${heure}:00`).toISOString();

const PAGE = {
  proId: "pro-1",
  slug: "atelier-cyp",
  nomAtelier: "Atelier Cyp",
  delaiMinHeures: 2,
  horizonJours: 14,
  pasCreneauxMinutes: 60,
  battementMinutes: 0,
  semaine: { joursOuverts: [0, 1, 2, 3, 4, 5, 6], heureOuverture: 9, heureFermeture: 12 },
  exceptions: [],
  exceptionsEquipe: [],
  occupes: [],
  prestations: [MANUCURE, POSE],
  equipe: [CYP, LEA, MAE],
} as unknown as PagePublique;

const heures = (jours: Array<{ iso: string; creneaux: number[] }> | null) => jours?.find((j) => j.iso === "2026-11-24")?.creneaux.map((m) => m / 60);

describe("équipe : qui fait quoi", () => {
  it("garde les personnes qui font la prestation", () => {
    expect(personnesPour(PAGE, "manucure").map((p) => p.prenom)).toEqual(["Cyp", "Léa", "Maé"]);
    expect(personnesPour(PAGE, "pose").map((p) => p.prenom)).toEqual(["Cyp", "Léa"]);
    expect(personnesPour({ ...PAGE, equipe: undefined } as PagePublique, "pose")).toEqual([]);
  });
});

describe("équipe : créneaux par personne", () => {
  it("chacun ses horaires : salon 9 h – 12 h, Léa 13 h – 19 h", () => {
    expect(heures(joursPour(PAGE, MANUCURE, 60, "cyp", 3, maintenant))).toEqual([9, 10, 11]);
    expect(heures(joursPour(PAGE, MANUCURE, 60, "lea", 3, maintenant))).toEqual([13, 14, 15, 16, 17, 18]);
  });

  it("« Peu importe » réunit les créneaux de toute l'équipe qui fait la prestation", () => {
    expect(heures(joursPour(PAGE, MANUCURE, 60, null, 3, maintenant))).toEqual([9, 10, 11, 13, 14, 15, 16, 17, 18]);
    // Maé ne fait pas la pose : seuls Cyp et Léa comptent.
    const occupes = [{ debut: demain("09:00"), fin: demain("12:00"), collaborateurId: "cyp" }];
    expect(heures(joursPour({ ...PAGE, occupes }, POSE, 90, null, 3, maintenant))).toEqual([13, 14, 15, 16, 17]);
  });

  it("un rendez-vous ne bloque que la personne qui le fait", () => {
    const occupes = [{ debut: demain("10:00"), fin: demain("11:00"), collaborateurId: "cyp" }];
    const page = { ...PAGE, occupes };
    expect(heures(joursPour(page, MANUCURE, 60, "cyp", 3, maintenant))).toEqual([9, 11]);
    expect(heures(joursPour(page, MANUCURE, 60, "mae", 3, maintenant))).toEqual([9, 10, 11]);
    expect(heures(joursPour(page, MANUCURE, 60, null, 3, maintenant))).toContain(10);
  });

  it("un rendez-vous sans personne (ancienne donnée) bloque tout le monde", () => {
    const regles = reglesPour({ ...PAGE, occupes: [{ debut: demain("10:00"), fin: demain("11:00") }] }, MANUCURE, 60)!;
    expect(reglesDePersonne(regles, PAGE, MAE).occupes).toHaveLength(1);
  });

  it("congés personnels, ouverture exceptionnelle du salon et absences", () => {
    const conges = { id: "e1", type: "conges" as const, dateDebut: "2026-11-24", dateFin: "2026-11-24", heureDebut: null, heureFin: null, motif: "", collaborateurId: "lea" };
    const page = { ...PAGE, exceptionsEquipe: [conges] };
    expect(heures(joursPour(page, MANUCURE, 60, "lea", 3, maintenant))).toEqual([]);
    expect(heures(joursPour(page, MANUCURE, 60, "cyp", 3, maintenant))).toEqual([9, 10, 11]);

    // Le salon ouvre exceptionnellement de 18 h à 20 h : pour qui suit ses horaires, pas pour Léa.
    const ouverture = { ...conges, id: "e2", type: "ouverture" as const, heureDebut: "18:00", heureFin: "20:00", collaborateurId: null };
    const page2 = { ...PAGE, exceptions: [ouverture] };
    expect(heures(joursPour(page2, MANUCURE, 60, "cyp", 3, maintenant))).toEqual([18, 19]);
    expect(heures(joursPour(page2, MANUCURE, 60, "lea", 3, maintenant))).toEqual([13, 14, 15, 16, 17, 18]);

    // Une absence de Léa de 15 h à 16 h.
    const absence = { ...conges, id: "e3", type: "fermeture" as const, heureDebut: "15:00", heureFin: "16:00" };
    expect(heures(joursPour({ ...PAGE, exceptionsEquipe: [absence] }, MANUCURE, 60, "lea", 3, maintenant))).toEqual([13, 14, 16, 17, 18]);
  });

  it("sans équipe (ancienne base) : le calcul du salon", () => {
    const page = { ...PAGE, equipe: undefined, occupes: [{ debut: demain("10:00"), fin: demain("11:00") }] } as PagePublique;
    expect(heures(joursPour(page, MANUCURE, 60, null, 3, maintenant))).toEqual([9, 11]);
  });

  it("équipe sans personne réservable pour la prestation : aucun créneau", () => {
    expect(heures(joursPour({ ...PAGE, equipe: [MAE] }, POSE, 90, null, 3, maintenant))).toEqual([]);
  });
});

describe("équipe : lecture de la page publique et réservation", () => {
  it("sépare les exceptions du salon de celles d'une personne, et lit l'équipe", () => {
    const page = versPage({
      page: { pro_id: "pro-1", slug: "atelier-cyp" },
      semaine: { jours_ouverts: [1, 2], heure_ouverture: 9, heure_fermeture: 18, horaires_semaine: null },
      exceptions: [
        { id: "s", type: "conges", date_debut: "2026-12-24", date_fin: "2026-12-26", collaborateur_id: null },
        { id: "p", type: "conges", date_debut: "2026-12-01", date_fin: "2026-12-02", collaborateur_id: "lea" },
      ],
      equipe: [
        { id: "cyp", prenom: "Cyp", couleur: "#7A2E4D", titulaire: true, toutes_prestations: true, prestations: [], horaires_semaine: null },
        { id: "lea", prenom: "Léa", couleur: "#2F7A6B", titulaire: false, toutes_prestations: false, prestations: ["pose"], horaires_semaine: jourSemaine("13:00", "19:00") },
      ],
      occupes: [{ debut: "2026-11-24T09:00:00Z", fin: "2026-11-24T10:00:00Z", collaborateur_id: "lea" }],
    });
    expect(page.exceptions.map((e) => e.id)).toEqual(["s"]);
    expect(page.exceptionsEquipe?.map((e) => [e.id, e.collaborateurId])).toEqual([["p", "lea"]]);
    expect(page.equipe?.map((p) => [p.prenom, p.toutesPrestations, p.prestations, !!p.semaine])).toEqual([
      ["Cyp", true, [], false],
      ["Léa", false, ["pose"], true],
    ]);
    expect(page.equipe?.[1].semaine?.plagesParJour?.[2]).toEqual([{ debut: 780, fin: 1140 }]);
    expect(page.occupes?.[0]).toEqual({ debut: "2026-11-24T09:00:00Z", fin: "2026-11-24T10:00:00Z", collaborateurId: "lea" });
  });

  it("ancienne base : pas d'équipe, les exceptions restent celles du salon", () => {
    const page = versPage({ page: { pro_id: "pro-1" }, exceptions: [{ id: "s", type: "conges", date_debut: "2026-12-24", date_fin: "2026-12-26" }] });
    expect(page.equipe).toBeUndefined();
    expect(page.exceptions).toHaveLength(1);
  });

  it("les horaires détaillés du salon (pause de midi) sont lus", () => {
    const page = versPage({
      page: { pro_id: "pro-1" },
      semaine: { jours_ouverts: [2], heure_ouverture: 9, heure_fermeture: 18, horaires_semaine: { "2": { ouvert: true, plages: [{ debut: "09:00", fin: "12:00" }, { debut: "14:00", fin: "18:00" }] } } },
    });
    expect(page.semaine?.plagesParJour?.[2]).toEqual([{ debut: 540, fin: 720 }, { debut: 840, fin: 1080 }]);
  });

  it("n'envoie la personne que si elle est choisie, et lit qui recevra le client", () => {
    const demande = { slug: "a", prestationId: "p", debut: new Date("2026-11-24T08:00:00Z"), options: [], prenom: "L", nom: "M", email: "l@m.fr", telephone: "0612345678", note: "" };
    expect(parametresReservation(demande)).not.toHaveProperty("p_collaborateur_id");
    expect(parametresReservation({ ...demande, collaborateurId: null })).not.toHaveProperty("p_collaborateur_id");
    expect(parametresReservation({ ...demande, collaborateurId: "lea" })).toMatchObject({ p_collaborateur_id: "lea" });
    expect(rendezVousConfirme({ id: "r", collaborateur: { id: "lea", prenom: "Léa" } }).collaborateur).toEqual({ id: "lea", prenom: "Léa" });
    expect(rendezVousConfirme({ id: "r" }).collaborateur).toBeNull();
  });
});
