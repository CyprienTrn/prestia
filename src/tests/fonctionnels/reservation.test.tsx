import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ReserverPage } from "@/pages/ReserverPage";
import { ModuleReservation } from "@/components/reservation/ModuleReservation";
import { connecter } from "@/tests/outils/authFactice";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

/** Demain à l'heure dite (heure locale) : toujours au-delà du délai de 2 h. */
const demain = (h: number, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d;
};

const OPTIONS = [
  { id: "nailart", nom: "Nail art", description: "", prixCentimes: 300, dureeMinutes: 5, unite: "ongle" },
  { id: "depose", nom: "Dépose", description: "", prixCentimes: 1000, dureeMinutes: 20, unite: "forfait" },
];

/** Ouvert tous les jours de 9 h à 19 h ; 15 min entre deux rendez-vous ; grille de 30 min. */
function donnees(modif: { occupes?: Array<{ debut: string; fin: string }>; sansHoraires?: boolean } = {}) {
  const d = donneesPagePublique();
  return {
    ...d,
    semaine: modif.sansHoraires ? null : { jours_ouverts: [0, 1, 2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 19 },
    occupes: modif.occupes ?? [],
    prestations: [
      { ...d.prestations[0], options: OPTIONS },
      { id: "presta-2", nom: "Manucure", description: "", duree_minutes: 30, prix_centimes: 2000, categorie: "Manucure", options: [] },
    ],
  };
}

function ouvrir(recherche = "", page: unknown = donnees()) {
  sb.repondreRpc("page_publique", ok(page));
  return rendre(<ReserverPage />, { route: `/pros/atelier-cyp/reserver${recherche}`, chemin: "/pros/:slug/reserver" });
}

/** Le bouton principal existe deux fois (récapitulatif sur ordinateur, barre du bas sur téléphone). */
const action = (nom: string) => screen.getAllByRole("button", { name: nom })[0];

async function remplirCoordonnees(utilisateur: ReturnType<typeof rendre>["utilisateur"]) {
  await utilisateur.type(screen.getByLabelText("Prénom"), "Léa");
  await utilisateur.type(screen.getByLabelText("Nom"), "Martin");
  await utilisateur.type(screen.getByLabelText("E-mail"), "lea@exemple.fr");
  await utilisateur.type(screen.getByLabelText("Téléphone"), "06 12 34 56 78");
}

beforeEach(() => {
  sb.repondreRpc("promotions_publiques", ok([]));
  sb.repondreRpc("reserver_en_ligne", (params) => {
    const debut = new Date(String(params?.p_debut));
    return ok({ id: "rdv-1", debut: debut.toISOString(), fin: new Date(debut.getTime() + 90 * 60_000).toISOString(), prestation: "Pose complète gel", prix_centimes: 5500, prix_initial_centimes: null, promotion_motif: null });
  });
});

describe("Réservation : depuis un créneau de la page publique", () => {
  it("arrive directement aux coordonnées, avec le créneau retenu, puis confirme", async () => {
    const creneau = demain(10);
    const { utilisateur } = ouvrir(`?prestation=presta-1&creneau=${encodeURIComponent(creneau.toISOString())}`);
    expect(await screen.findByRole("heading", { name: "Vos coordonnées" })).toBeInTheDocument();
    const recap = screen.getByRole("complementary", { name: "Votre réservation" });
    expect(within(recap).getByText(/à 10:00$/)).toBeInTheDocument();
    expect(within(recap).getByText("Pose complète gel")).toBeInTheDocument();

    await remplirCoordonnees(utilisateur);
    await utilisateur.type(screen.getByLabelText(/Un mot pour le professionnel/), "Forme amande");
    await utilisateur.click(action("Confirmer le rendez-vous"));

    expect(await screen.findByRole("heading", { name: "Rendez-vous confirmé" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Atelier Cyp vous attend .* à 10:00/);
    expect(sb.appelsRpc("reserver_en_ligne")[0].params).toMatchObject({
      p_slug: "atelier-cyp",
      p_prestation_id: "presta-1",
      p_debut: creneau.toISOString(),
      p_prenom: "Léa",
      p_nom: "Martin",
      p_email: "lea@exemple.fr",
      p_note: "Forme amande",
      p_options: [],
    });
    const agenda = screen.getByRole("link", { name: "Ajouter à mon agenda" });
    expect(agenda).toHaveAttribute("download", "rendez-vous.ics");
    expect(decodeURIComponent(agenda.getAttribute("href")!)).toContain("SUMMARY:Pose complète gel · Atelier Cyp");
  });

  it("un créneau déjà pris renvoie au choix du créneau, avec une explication", async () => {
    const creneau = demain(10);
    ouvrir(`?prestation=presta-1&creneau=${encodeURIComponent(creneau.toISOString())}`, donnees({ occupes: [{ debut: demain(10).toISOString(), fin: demain(11, 30).toISOString() }] }));
    expect(await screen.findByRole("heading", { name: "Quand ?" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Le créneau choisi n'est plus disponible.");
    // Le jour proposé est bien celui des créneaux de la page publique : 10 h n'y figure pas.
    expect(screen.queryByRole("button", { name: "10:00", pressed: true })).not.toBeInTheDocument();
  });
});

describe("Réservation : parcours complet", () => {
  it("prestation et options, créneau, coordonnées ; l'adresse suit le parcours", async () => {
    const { utilisateur, adresse } = ouvrir();
    expect(await screen.findByRole("heading", { name: "Quelle prestation ?" })).toBeInTheDocument();
    expect(action("Choisir un créneau")).toBeDisabled();

    await utilisateur.click(screen.getByRole("radio", { name: /Pose complète gel/ }));
    await utilisateur.click(screen.getByRole("checkbox", { name: /Nail art/ }));
    await utilisateur.click(screen.getByRole("button", { name: "Un ongle de plus pour Nail art" }));
    expect(screen.getByText("2 ongles")).toBeInTheDocument();
    expect(screen.getByText(/Avec vos options : 1 h 40/)).toBeInTheDocument();
    const recap = screen.getByRole("complementary", { name: "Votre réservation" });
    expect(within(recap).getByText(/Nail art \(2 ongles\)/)).toBeInTheDocument();
    expect(within(recap).getByText("61 €")).toBeInTheDocument();
    await waitFor(() => expect(adresse()).toBe("/pros/atelier-cyp/reserver?prestation=presta-1&options=nailart%3A2"));

    await utilisateur.click(action("Choisir un créneau"));
    expect(screen.getByRole("heading", { name: "Quand ?" })).toBeInTheDocument();
    expect(screen.getByText("Pose complète gel avec options · 1 h 40")).toBeInTheDocument();
    expect(action("Continuer")).toBeDisabled();
    const premier = screen.getAllByRole("group", { name: /Créneaux du/ })[0];
    const bouton = within(premier).getAllByRole("button")[0];
    await utilisateur.click(bouton);
    expect(bouton).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(adresse()).toMatch(/creneau=/));

    await utilisateur.click(action("Continuer"));
    await remplirCoordonnees(utilisateur);
    await utilisateur.click(action("Confirmer le rendez-vous"));
    await screen.findByRole("heading", { name: "Rendez-vous confirmé" });
    expect(sb.appelsRpc("reserver_en_ligne")[0].params).toMatchObject({ p_options: [{ id: "nailart", quantite: 2 }] });
  });

  it("change de jour dans la bande des jours", async () => {
    const { utilisateur } = ouvrir("?prestation=presta-2");
    await screen.findByRole("heading", { name: "Quand ?" });
    const jours = within(screen.getByRole("group", { name: "Jours" }));
    const apresDemain = jours.getAllByRole("button")[2];
    await utilisateur.click(apresDemain);
    expect(apresDemain).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("group", { name: /Créneaux du/ })[0]).toHaveAccessibleName(new RegExp(apresDemain.getAttribute("aria-label")!.split(",")[0]));
  });

  it("une option qui allonge trop le rendez-vous annule le créneau choisi", async () => {
    // Pose demain à 10 h : fin 11 h 30 + 15 min, juste avant un rendez-vous à 12 h. Avec la dépose (+20 min), plus possible.
    const { utilisateur } = ouvrir(
      `?prestation=presta-1&creneau=${encodeURIComponent(demain(10).toISOString())}`,
      donnees({ occupes: [{ debut: demain(12).toISOString(), fin: demain(13).toISOString() }] }),
    );
    await screen.findByRole("heading", { name: "Vos coordonnées" });
    await utilisateur.click(screen.getByRole("button", { name: /Prestation$/ }));
    await utilisateur.click(screen.getByRole("checkbox", { name: /Dépose/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Avec ces options, le créneau choisi ne tient plus.");
    expect(within(screen.getByRole("complementary", { name: "Votre réservation" })).getByText("À choisir")).toBeInTheDocument();
  });

  it("vérifie les coordonnées avant d'envoyer", async () => {
    const { utilisateur } = ouvrir(`?prestation=presta-2&creneau=${encodeURIComponent(demain(15).toISOString())}`);
    await screen.findByRole("heading", { name: "Vos coordonnées" });
    await utilisateur.type(screen.getByLabelText("E-mail"), "pas-un-mail");
    await utilisateur.click(action("Confirmer le rendez-vous"));
    expect(screen.getByText("Indiquez votre prénom.")).toBeInTheDocument();
    expect(screen.getByText("Indiquez une adresse e-mail valide.")).toBeInTheDocument();
    expect(screen.getByText("Indiquez un numéro à 10 chiffres.")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true");
    expect(sb.appelsRpc("reserver_en_ligne")).toHaveLength(0);
  });

  it("créneau pris entre-temps : retour au choix du créneau, disponibilités rechargées", async () => {
    sb.repondreRpc("reserver_en_ligne", echec("creneau_indisponible", "P0001"));
    const { utilisateur } = ouvrir(`?prestation=presta-2&creneau=${encodeURIComponent(demain(15).toISOString())}`);
    await screen.findByRole("heading", { name: "Vos coordonnées" });
    await remplirCoordonnees(utilisateur);
    await utilisateur.click(action("Confirmer le rendez-vous"));
    expect(await screen.findByRole("heading", { name: "Quand ?" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Ce créneau vient d'être pris. Choisissez-en un autre.");
    await waitFor(() => expect(sb.appelsRpc("page_publique").length).toBeGreaterThanOrEqual(2));
  });

  it("client connecté : coordonnées préremplies", async () => {
    connecter("client", { full_name: "Léa Martin" }, { email: "lea@exemple.fr" });
    ouvrir(`?prestation=presta-2&creneau=${encodeURIComponent(demain(15).toISOString())}`);
    await screen.findByRole("heading", { name: "Vos coordonnées" });
    expect(screen.getByLabelText("Prénom")).toHaveValue("Léa");
    expect(screen.getByLabelText("Nom")).toHaveValue("Martin");
    expect(screen.getByLabelText("E-mail")).toHaveValue("lea@exemple.fr");
  });

  it("promotion : prix barré et motif dans le récapitulatif", async () => {
    sb.repondreRpc("promotions_publiques", ok([{ pro_id: "pro-1", prestation_id: "presta-1", prix_initial: 5500, prix: 4400, motif: "Noël", type: "pourcentage", valeur: 20, fin: null }]));
    ouvrir("?prestation=presta-1");
    await screen.findByRole("heading", { name: "Quand ?" });
    const recap = within(screen.getByRole("complementary", { name: "Votre réservation" }));
    expect(recap.getByText("55 €").closest("s")).not.toBeNull();
    expect(recap.getByText("44 €")).toBeInTheDocument();
    expect(recap.getByText(/Noël −20 %/)).toBeInTheDocument();
  });
});

describe("Réservation : cas particuliers", () => {
  it("horaires illisibles : pas de réservation en ligne, explication", async () => {
    ouvrir("?prestation=presta-2", donnees({ sansHoraires: true }));
    expect(await screen.findByText(/ne sont pas consultables en ligne/)).toBeInTheDocument();
  });

  it("adresse inconnue", async () => {
    ouvrir("", null);
    expect(await screen.findByRole("heading", { name: "Professionnel introuvable" })).toBeInTheDocument();
  });

  it("intégré dans une autre page (widget) : rien n'est fixé à l'écran, retour par lien simple", async () => {
    sb.repondreRpc("page_publique", ok(donnees()));
    const { container } = rendre(<ModuleReservation slug="atelier-cyp" integre lienRetour="https://prestia.fr/pros/atelier-cyp" />);
    await screen.findByRole("heading", { name: "Quelle prestation ?" });
    expect(container.querySelector(".fixed")).toBeNull();
    expect(screen.getByRole("link", { name: "Retour à la page de Atelier Cyp" })).toHaveAttribute("href", "https://prestia.fr/pros/atelier-cyp");
  });
});
