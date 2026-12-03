import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ReserverPage } from "@/pages/ReserverPage";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const demain = (h: number, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d;
};

const tousLesJours = (debut: string, fin: string) =>
  Object.fromEntries(Array.from({ length: 7 }, (_, j) => [String(j), { ouvert: true, plages: [{ debut, fin }] }]));

/** Salon ouvert tous les jours de 9 h à 19 h. Cyp suit le salon ; Léa travaille de 13 h à 19 h ; Maé ne fait que la pose. */
function donnees(modif: { occupes?: unknown[]; equipe?: unknown[] } = {}) {
  const d = donneesPagePublique();
  return {
    ...d,
    semaine: { jours_ouverts: [0, 1, 2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 19 },
    occupes: modif.occupes ?? [],
    prestations: [
      d.prestations[0],
      { id: "presta-2", nom: "Manucure", description: "", duree_minutes: 30, prix_centimes: 2000, categorie: "Manucure", options: [] },
    ],
    equipe: modif.equipe ?? [
      { id: "cyp", prenom: "Cyp", couleur: "#7A2E4D", titulaire: true, toutes_prestations: true, prestations: [], horaires_semaine: null },
      { id: "lea", prenom: "Léa", couleur: "#2F7A6B", titulaire: false, toutes_prestations: true, prestations: [], horaires_semaine: tousLesJours("13:00", "19:00") },
      { id: "mae", prenom: "Maé", couleur: "#B4456B", titulaire: false, toutes_prestations: false, prestations: ["presta-1"], horaires_semaine: null },
    ],
  };
}

function ouvrir(recherche = "", page: unknown = donnees()) {
  sb.repondreRpc("page_publique", ok(page));
  return rendre(<ReserverPage />, { route: `/pros/atelier-cyp/reserver${recherche}`, chemin: "/pros/:slug/reserver" });
}

const action = (nom: string) => screen.getAllByRole("button", { name: nom })[0];
const avecQui = () => within(screen.getByRole("radiogroup", { name: "Avec qui" }));
const voirDemain = async (utilisateur: ReturnType<typeof rendre>["utilisateur"]) =>
  utilisateur.click(within(screen.getByRole("group", { name: "Jours" })).getAllByRole("button")[1]);
const heuresAffichees = () =>
  screen.queryAllByRole("group", { name: /Créneaux du/ }).flatMap((g) => within(g).getAllByRole("button").map((b) => b.textContent));

beforeEach(() => {
  sb.repondreRpc("promotions_publiques", ok([]));
  sb.repondreRpc("reserver_en_ligne", (params) => {
    const debut = new Date(String(params?.p_debut));
    const prenoms: Record<string, string> = { cyp: "Cyp", lea: "Léa" };
    const qui = String(params?.p_collaborateur_id ?? "cyp");
    return ok({
      id: "rdv-1",
      debut: debut.toISOString(),
      fin: new Date(debut.getTime() + 30 * 60_000).toISOString(),
      prestation: "Manucure",
      prix_centimes: 2000,
      prix_initial_centimes: null,
      promotion_motif: null,
      collaborateur: { id: qui, prenom: prenoms[qui] },
    });
  });
});

describe("Réservation avec une équipe", () => {
  it("le client choisit Léa : seuls ses créneaux s'affichent, et la réservation lui revient", async () => {
    const { utilisateur, adresse } = ouvrir("?prestation=presta-2");
    await screen.findByRole("heading", { name: "Quand ?" });
    expect(screen.getByRole("heading", { name: "Avec qui ?" })).toBeInTheDocument();
    expect(avecQui().getAllByRole("radio").map((r) => r.textContent)).toEqual(["Peu importe", "CCyp", "LLéa"]);
    expect(avecQui().getByRole("radio", { name: "Peu importe" })).toHaveAttribute("aria-checked", "true");

    await voirDemain(utilisateur);
    expect(heuresAffichees()).toContain("9:00");

    await utilisateur.click(avecQui().getByRole("radio", { name: /Léa/ }));
    await waitFor(() => expect(adresse()).toMatch(/avec=lea/));
    await voirDemain(utilisateur);
    expect(heuresAffichees()).not.toContain("9:00");
    expect(heuresAffichees()[0]).toBe("13:00");
    const recap = screen.getByRole("complementary", { name: "Votre réservation" });
    expect(within(recap).getByText("Léa")).toBeInTheDocument();

    await utilisateur.click(screen.getAllByRole("button", { name: "13:00" })[0]);
    await utilisateur.click(action("Continuer"));
    await utilisateur.type(screen.getByLabelText("Prénom"), "Inès");
    await utilisateur.type(screen.getByLabelText("Nom"), "Petit");
    await utilisateur.type(screen.getByLabelText("E-mail"), "ines@exemple.fr");
    await utilisateur.type(screen.getByLabelText("Téléphone"), "06 12 34 56 78");
    await utilisateur.click(action("Confirmer le rendez-vous"));

    await screen.findByRole("heading", { name: "Rendez-vous confirmé" });
    expect(sb.appelsRpc("reserver_en_ligne")[0].params).toMatchObject({ p_collaborateur_id: "lea", p_debut: demain(13).toISOString() });
    expect(screen.getByRole("status")).toHaveTextContent(/à 13:00, avec Léa\./);
  });

  it("« Peu importe » n'envoie personne : la base choisit la première personne libre", async () => {
    const { utilisateur } = ouvrir(`?prestation=presta-2&creneau=${encodeURIComponent(demain(10).toISOString())}`);
    await screen.findByRole("heading", { name: "Vos coordonnées" });
    await utilisateur.type(screen.getByLabelText("Prénom"), "Inès");
    await utilisateur.type(screen.getByLabelText("Nom"), "Petit");
    await utilisateur.type(screen.getByLabelText("E-mail"), "ines@exemple.fr");
    await utilisateur.type(screen.getByLabelText("Téléphone"), "06 12 34 56 78");
    await utilisateur.click(action("Confirmer le rendez-vous"));
    await screen.findByRole("heading", { name: "Rendez-vous confirmé" });
    expect(sb.appelsRpc("reserver_en_ligne")[0].params).not.toHaveProperty("p_collaborateur_id");
    expect(screen.getByRole("status")).toHaveTextContent(/avec Cyp\./);
  });

  it("un créneau pris par Cyp reste libre pour l'équipe, mais pas avec Cyp", async () => {
    const occupes = [{ debut: demain(13).toISOString(), fin: demain(14).toISOString(), collaborateur_id: "cyp" }];
    const { utilisateur } = ouvrir("?prestation=presta-2", donnees({ occupes }));
    await screen.findByRole("heading", { name: "Quand ?" });
    await voirDemain(utilisateur);
    expect(heuresAffichees()).toContain("13:00");
    await utilisateur.click(screen.getAllByRole("button", { name: "13:00" })[0]);

    await utilisateur.click(avecQui().getByRole("radio", { name: /Cyp/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Cyp n'est pas libre à ce moment-là. Choisissez un autre créneau.");
    await voirDemain(utilisateur);
    expect(heuresAffichees()).not.toContain("13:00");
    expect(action("Continuer")).toBeDisabled();
  });

  it("lien « avec Léa » sur un créneau qu'elle ne fait pas : retour au choix du créneau", async () => {
    ouvrir(`?prestation=presta-2&avec=lea&creneau=${encodeURIComponent(demain(10).toISOString())}`);
    expect(await screen.findByRole("heading", { name: "Quand ?" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Le créneau choisi n'est plus disponible.");
    expect(avecQui().getByRole("radio", { name: /Léa/ })).toHaveAttribute("aria-checked", "true");
  });

  it("la personne choisie ne fait pas la nouvelle prestation : retour à « Peu importe »", async () => {
    const { utilisateur } = ouvrir("?prestation=presta-1&avec=mae");
    await screen.findByRole("heading", { name: "Quand ?" });
    expect(avecQui().getByRole("radio", { name: /Maé/ })).toHaveAttribute("aria-checked", "true");
    await utilisateur.click(screen.getByRole("button", { name: /Modifier : prestation/ }));
    await utilisateur.click(screen.getByRole("radio", { name: /Manucure/ }));
    await utilisateur.click(action("Choisir un créneau"));
    expect(avecQui().queryByRole("radio", { name: /Maé/ })).not.toBeInTheDocument();
    expect(avecQui().getByRole("radio", { name: "Peu importe" })).toHaveAttribute("aria-checked", "true");
  });

  it("une seule personne pour la prestation : pas de choix à faire", async () => {
    const equipe = [{ id: "cyp", prenom: "Cyp", couleur: "#7A2E4D", titulaire: true, toutes_prestations: true, prestations: [], horaires_semaine: null }];
    ouvrir("?prestation=presta-2", donnees({ equipe }));
    await screen.findByRole("heading", { name: "Quand ?" });
    expect(screen.queryByRole("heading", { name: "Avec qui ?" })).not.toBeInTheDocument();
  });

  it("la personne n'est plus réservable au moment de confirmer : retour au créneau, « Peu importe »", async () => {
    sb.repondreRpc("reserver_en_ligne", echec("collaborateur_introuvable", "P0001"));
    const { utilisateur } = ouvrir(`?prestation=presta-2&avec=lea&creneau=${encodeURIComponent(demain(14).toISOString())}`);
    await screen.findByRole("heading", { name: "Vos coordonnées" });
    await utilisateur.type(screen.getByLabelText("Prénom"), "Inès");
    await utilisateur.type(screen.getByLabelText("Nom"), "Petit");
    await utilisateur.type(screen.getByLabelText("E-mail"), "ines@exemple.fr");
    await utilisateur.type(screen.getByLabelText("Téléphone"), "06 12 34 56 78");
    await utilisateur.click(action("Confirmer le rendez-vous"));
    expect(await screen.findByRole("heading", { name: "Quand ?" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Cette personne ne prend plus cette prestation en ligne.");
    expect(avecQui().getByRole("radio", { name: "Peu importe" })).toHaveAttribute("aria-checked", "true");
  });
});
