import { describe, expect, it } from "vitest";
import type { PagePublique, PrestationPublique } from "@/lib/pagePubliqueService";
import {
  conditionsAnnulation,
  creneauDepuisTexte,
  creneauLibre,
  detailReservation,
  fichierAgenda,
  instantDe,
  joursReservables,
  libelleCreneau,
  lieu,
  moments,
  nettoyerChoix,
  optionsDepuisTexte,
  optionsVersTexte,
  reglesPour,
} from "@/lib/reservation";
import { ErreurReservation, reserver } from "@/lib/reservationService";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const POSE: PrestationPublique = {
  id: "pose",
  nom: "Pose complète gel",
  description: "",
  dureeMinutes: 90,
  prixCentimes: 5500,
  pauseMinutes: 15,
  categorie: "Gel",
  acompteType: "aucun",
  acompteValeur: 0,
  options: [
    { id: "nailart", nom: "Nail art", description: "", prixCentimes: 300, dureeMinutes: 5, unite: "ongle" },
    { id: "depose", nom: "Dépose", description: "", prixCentimes: 1000, dureeMinutes: 20, unite: "forfait" },
  ],
};

const PAGE = {
  proId: "pro-1",
  slug: "atelier-cyp",
  nomAtelier: "Atelier Cyp",
  typeLieu: "domicile",
  ville: "Tours",
  quartier: "Tours Nord",
  adresse: null,
  codePostal: null,
  telephone: null,
  delaiMinHeures: 2,
  horizonJours: 60,
  pasCreneauxMinutes: 30,
  battementMinutes: 15,
  annulationDelaiHeures: 24,
  politiqueTexte: "",
  semaine: { joursOuverts: [0, 1, 2, 3, 4, 5, 6], heureOuverture: 9, heureFermeture: 19 },
  exceptions: [],
  occupes: [],
  prestations: [POSE],
} as unknown as PagePublique;

describe("durée et prix", () => {
  it("prestation seule", () => {
    expect(detailReservation(POSE, [])).toMatchObject({ dureeMinutes: 90, supplementCentimes: 0, prixCentimes: 5500, prixInitialCentimes: null });
  });

  it("options : par ongle (multipliées) et forfait", () => {
    const d = detailReservation(POSE, [{ id: "nailart", quantite: 4 }, { id: "depose", quantite: 3 }]);
    expect(d.options.map((o) => [o.option.id, o.quantite, o.prixCentimes, o.dureeMinutes])).toEqual([
      ["nailart", 4, 1200, 20],
      ["depose", 1, 1000, 20],
    ]);
    expect(d).toMatchObject({ dureeMinutes: 130, supplementCentimes: 2200, prixCentimes: 7700 });
  });

  it("quantité bornée de 1 à 10 ; option inconnue ignorée", () => {
    expect(detailReservation(POSE, [{ id: "nailart", quantite: 25 }]).options[0].quantite).toBe(10);
    expect(detailReservation(POSE, [{ id: "nailart", quantite: 0 }]).options[0].quantite).toBe(1);
    expect(detailReservation(POSE, [{ id: "inconnue", quantite: 1 }]).options).toHaveLength(0);
  });

  it("promotion : sur la prestation, les options s'ajoutent au prix réduit et au prix habituel", () => {
    const enPromo = { ...POSE, prixCentimes: 4400, promo: { prixInitialCentimes: 5500, prixCentimes: 4400, motif: "Noël", type: "pourcentage" as const, valeur: 20, fin: null } };
    expect(detailReservation(enPromo, [{ id: "depose", quantite: 1 }])).toMatchObject({ prixCentimes: 5400, prixInitialCentimes: 6500 });
  });

  it("nettoie les choix : options de la prestation, une fois chacune", () => {
    expect(nettoyerChoix(POSE, [{ id: "depose", quantite: 1 }, { id: "depose", quantite: 1 }, { id: "x", quantite: 1 }])).toEqual([{ id: "depose", quantite: 1 }]);
  });
});

describe("adresse", () => {
  it("options lues et écrites", () => {
    expect(optionsDepuisTexte("nailart:3,depose")).toEqual([{ id: "nailart", quantite: 3 }, { id: "depose", quantite: 1 }]);
    expect(optionsDepuisTexte("")).toEqual([]);
    expect(optionsVersTexte([{ id: "nailart", quantite: 3 }, { id: "depose", quantite: 1 }])).toBe("nailart:3,depose");
  });

  it("créneau lu depuis l'instant ISO, en heure locale", () => {
    const instant = new Date(2026, 10, 24, 9, 30);
    expect(creneauDepuisTexte(instant.toISOString())).toEqual({ jour: "2026-11-24", minutes: 570 });
    expect(creneauDepuisTexte("n'importe quoi")).toBeNull();
    expect(creneauDepuisTexte(null)).toBeNull();
    expect(instantDe({ jour: "2026-11-24", minutes: 570 }).getTime()).toBe(instant.getTime());
  });
});

describe("créneaux", () => {
  const maintenant = new Date(2026, 10, 23, 8, 0);

  it("même moteur que la page publique, jusqu'à l'horizon inclus", () => {
    const regles = reglesPour(PAGE, POSE, 90)!;
    const jours = joursReservables(regles, maintenant);
    expect(jours).toHaveLength(61);
    // Aujourd'hui, délai de 2 h : premier créneau à 10 h ; dernier départ possible 17 h 30 (fin 19 h).
    expect(jours[0].creneaux[0]).toBe(600);
    expect(jours[1].creneaux.at(-1)).toBe(1050);
  });

  it("la pause, le temps entre deux rendez-vous et les options comptent", () => {
    const occupe = { debut: new Date(2026, 10, 24, 12, 0).toISOString(), fin: new Date(2026, 10, 24, 13, 0).toISOString() };
    const regles = reglesPour({ ...PAGE, occupes: [occupe] } as PagePublique, POSE, 90)!;
    const demain = joursReservables(regles, maintenant)[1];
    // 90 min + 15 min de pause + 15 min avant 12 h : 10 h est le dernier départ du matin.
    expect(creneauLibre({ jour: "2026-11-24", minutes: 600 }, [demain])).toBe(true);
    expect(creneauLibre({ jour: "2026-11-24", minutes: 630 }, [demain])).toBe(false);
    // Reprise à 13 h + 15 min : 13 h 30 est le premier départ de l'après-midi.
    expect(demain.creneaux.filter((m) => m >= 720)[0]).toBe(810);
    const avecOptions = reglesPour({ ...PAGE, occupes: [occupe] } as PagePublique, POSE, 130)!;
    expect(creneauLibre({ jour: "2026-11-24", minutes: 600 }, joursReservables(avecOptions, maintenant))).toBe(false);
  });

  it("pas de réservation en ligne sans horaires ou sans rendez-vous pris lisibles", () => {
    expect(reglesPour({ ...PAGE, semaine: null } as PagePublique, POSE, 90)).toBeNull();
    expect(reglesPour({ ...PAGE, occupes: null } as PagePublique, POSE, 90)).toBeNull();
  });

  it("rangés par moment de la journée", () => {
    expect(moments([540, 690, 720, 1050, 1080]).map((m) => [m.titre, m.creneaux.length])).toEqual([
      ["Matin", 2],
      ["Après-midi", 2],
      ["Soir", 1],
    ]);
  });
});

describe("textes", () => {
  it("créneau, lieu et conditions d'annulation", () => {
    expect(libelleCreneau({ jour: "2026-11-24", minutes: 570 })).toBe("mardi 24 novembre à 9:30");
    expect(lieu(PAGE)).toBe("À domicile, Tours Nord, Tours");
    expect(lieu({ ...PAGE, typeLieu: "salon", adresse: "12 rue Nationale", codePostal: "37000" } as PagePublique)).toBe("12 rue Nationale, 37000 Tours");
    expect(conditionsAnnulation(PAGE)).toBe("Annulation gratuite jusqu'à 24 h avant le rendez-vous.");
    expect(conditionsAnnulation({ ...PAGE, politiqueTexte: "Prévenez 48 h avant." } as PagePublique)).toBe("Prévenez 48 h avant.");
  });

  it("fichier d'agenda", () => {
    const ics = fichierAgenda({
      id: "rdv-1",
      titre: "Pose; gel, Atelier",
      debut: new Date(Date.UTC(2026, 10, 24, 8, 30)),
      fin: new Date(Date.UTC(2026, 10, 24, 10, 0)),
      lieu: "Tours",
      description: "Ligne 1\nLigne 2",
    });
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("DTSTART:20261124T083000Z");
    expect(ics).toContain("DTEND:20261124T100000Z");
    expect(ics).toContain("SUMMARY:Pose\\; gel\\, Atelier");
    expect(ics).toContain("DESCRIPTION:Ligne 1\\nLigne 2");
    expect(ics).toContain("UID:rdv-1@prestia");
  });
});

describe("réservation", () => {
  it("envoie la demande sans prix, et lit la réponse", async () => {
    sb.repondreRpc("reserver_en_ligne", ok({ id: "rdv-1", debut: "2026-11-24T08:30:00Z", fin: "2026-11-24T10:00:00Z", prestation: "Pose", prix_centimes: 4400, prix_initial_centimes: 5500, promotion_motif: "Noël" }));
    const rdv = await reserver({
      slug: "atelier-cyp",
      prestationId: "pose",
      debut: new Date("2026-11-24T08:30:00Z"),
      options: [{ id: "depose", quantite: 1 }],
      prenom: " Léa ",
      nom: "Martin",
      email: "lea@exemple.fr",
      telephone: "0612345678",
      note: "",
    });
    expect(sb.appelsRpc("reserver_en_ligne")[0].params).toEqual({
      p_slug: "atelier-cyp",
      p_prestation_id: "pose",
      p_debut: "2026-11-24T08:30:00.000Z",
      p_prenom: "Léa",
      p_nom: "Martin",
      p_email: "lea@exemple.fr",
      p_telephone: "0612345678",
      p_note: "",
      p_options: [{ id: "depose", quantite: 1 }],
    });
    expect(rdv).toEqual({ id: "rdv-1", debut: "2026-11-24T08:30:00Z", fin: "2026-11-24T10:00:00Z", prestation: "Pose", prixCentimes: 4400, prixInitialCentimes: 5500, promotionMotif: "Noël", collaborateur: null });
  });

  it("traduit les refus de la base", async () => {
    sb.repondreRpc("reserver_en_ligne", echec("creneau_indisponible", "P0001"));
    const demande = { slug: "a", prestationId: "p", debut: new Date(), options: [], prenom: "L", nom: "M", email: "l@m.fr", telephone: "0612345678", note: "" };
    const erreur = await reserver(demande).catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(ErreurReservation);
    expect(erreur).toMatchObject({ code: "creneau_indisponible", creneauEnCause: true, message: "Ce créneau vient d'être pris. Choisissez-en un autre." });

    sb.repondreRpc("reserver_en_ligne", echec("limite_atteinte", "P0001"));
    expect(await reserver(demande).catch((e: ErreurReservation) => [e.code, e.creneauEnCause])).toEqual(["limite_atteinte", false]);
    sb.repondreRpc("reserver_en_ligne", echec("boum"));
    expect(await reserver(demande).catch((e: ErreurReservation) => e.code)).toBe("inconnue");
  });
});
