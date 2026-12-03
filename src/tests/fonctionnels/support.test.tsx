import { screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { AidePage } from "@/pages/AidePage";
import { DemandeSupportPage } from "@/pages/DemandeSupportPage";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

/** Les quatre adresses de l'aide, comme dans App.tsx. */
const AIDE = (
  <Routes>
    <Route path="/aide" element={<AidePage />} />
    <Route path="/aide/demandes/:id" element={<DemandeSupportPage />} />
    <Route path="/espace/aide" element={<AidePage />} />
    <Route path="/espace/aide/demandes/:id" element={<DemandeSupportPage />} />
    <Route path="*" element={null} />
  </Routes>
);

const formulaire = () => screen.getByRole("region", { name: "Écrire à Gloss" });
const params = (nom: string) => sb.appelsRpc(nom).at(-1)?.params as Record<string, unknown>;

beforeEach(() => {
  sb.repondreRpc("support_coordonnees", ok({ email: "aide@prestia.fr", delai: "sous 24 heures" }));
});

/* ------------------------------------------------------------------ */
/* Centre d'aide                                                       */
/* ------------------------------------------------------------------ */

describe("Centre d'aide : visiteur", () => {
  it("Gloss accueille, l'adresse e-mail et le délai viennent des réglages", async () => {
    rendre(AIDE, { route: "/aide" });
    expect(screen.getByRole("heading", { level: 1, name: "Bonjour, je suis Gloss" })).toBeInTheDocument();
    const contact = screen.getByRole("complementary", { name: "Contacter l'équipe" });
    const lien = await within(contact).findByRole("link", { name: "aide@prestia.fr" });
    expect(lien).toHaveAttribute("href", expect.stringMatching(/^mailto:aide@prestia\.fr\?subject=/));
    expect(within(contact).getByText("Réponse sous 24 heures.")).toBeInTheDocument();
  });

  it("questions pour les clients par défaut, celles des pros sur demande", async () => {
    const { utilisateur } = rendre(AIDE, { route: "/aide" });
    expect(screen.getByText("Comment réserver un rendez-vous ?", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText("Réserver un rendez-vous", { selector: "h3" })).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("radio", { name: "Professionnel" }));
    expect(screen.getByRole("radio", { name: "Professionnel" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Bien démarrer", { selector: "h3" })).toBeInTheDocument();
    expect(screen.queryByText("Réserver un rendez-vous", { selector: "h3" })).not.toBeInTheDocument();
  });

  it("recherche, et sans réponse toute prête, Gloss propose de poser la question", async () => {
    const { utilisateur } = rendre(AIDE, { route: "/aide" });
    const recherche = screen.getByRole("searchbox", { name: "Rechercher dans l'aide" });
    await utilisateur.type(recherche, "annuler");
    expect(screen.getByRole("heading", { name: /réponses? pour « annuler »/ })).toBeInTheDocument();

    await utilisateur.clear(recherche);
    await utilisateur.type(recherche, "chaussettes vertes");
    expect(screen.getByRole("heading", { name: "Aucune réponse toute prête" })).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Poser cette question" }));
    const form = formulaire();
    expect(within(form).getByRole("textbox", { name: /Sujet/ })).toHaveValue("chaussettes vertes");
    expect(within(form).getByRole("radio", { name: /J'ai une question/ })).toHaveAttribute("aria-checked", "true");
  });

  it("demande l'adresse, vérifie la saisie, puis envoie", async () => {
    sb.repondreRpc("support_envoyer", ok({ id: "", numero: 1042, email: "lea@exemple.fr" }));
    const { utilisateur } = rendre(AIDE, { route: "/aide" });
    const form = formulaire();
    await utilisateur.click(within(form).getByRole("button", { name: "Envoyer à Gloss" }));
    expect(within(form).getByText("Choisissez le type de demande.")).toBeInTheDocument();
    expect(within(form).getByText("Indiquez une adresse e-mail valide pour recevoir la réponse.")).toBeInTheDocument();
    expect(sb.appelsRpc("support_envoyer")).toHaveLength(0);

    await utilisateur.click(within(form).getByRole("radio", { name: /J'ai une question/ }));
    await utilisateur.selectOptions(within(form).getByRole("combobox", { name: /Thème/ }), "reservation");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Sujet/ }), "Réserver pour deux");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Votre message/ }), "Puis-je réserver pour ma sœur en même temps ?");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Votre nom/ }), "Léa");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Votre e-mail/ }), "lea@exemple.fr");
    await utilisateur.click(within(form).getByRole("button", { name: "Envoyer à Gloss" }));

    const merci = await within(form).findByRole("status");
    expect(within(merci).getByText("Demande n° 1042")).toBeInTheDocument();
    expect(merci).toHaveTextContent("Une copie vient de partir à lea@exemple.fr, et l'équipe vous répond sous 24 heures.");
    expect(within(merci).queryByRole("link", { name: "Suivre ma demande" })).not.toBeInTheDocument();
    expect(params("support_envoyer")).toMatchObject({
      p_type: "question",
      p_theme: "reservation",
      p_sujet: "Réserver pour deux",
      p_email: "lea@exemple.fr",
      p_nom: "Léa",
      p_page: null,
      p_piege: null,
    });
  });

  it("les refus de la base sont expliqués", async () => {
    sb.repondreRpc("support_envoyer", echec("trop_de_demandes"));
    const { utilisateur } = rendre(AIDE, { route: "/aide?type=question" });
    const form = formulaire();
    await utilisateur.selectOptions(within(form).getByRole("combobox", { name: /Thème/ }), "compte");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Sujet/ }), "Mot de passe");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Votre message/ }), "Je ne reçois pas le lien.");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Votre e-mail/ }), "lea@exemple.fr");
    await utilisateur.click(within(form).getByRole("button", { name: "Envoyer à Gloss" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Vous nous avez déjà beaucoup écrit cette heure-ci.");
  });
});

describe("Centre d'aide : professionnel connecté", () => {
  beforeEach(() => connecter("pro"));

  it("signalement depuis Gloss : type et page déjà remplis, réponse sur l'adresse du compte", async () => {
    sb.repondreRpc("support_envoyer", ok({ id: "d1", numero: 1043, email: "cyp@atelier.fr" }));
    const { utilisateur, adresse } = rendre(AIDE, { route: "/espace/aide?type=probleme&page=%2Fespace%2Fagenda" });
    const form = formulaire();
    expect(within(form).getByRole("radio", { name: /Je signale un problème/ })).toHaveAttribute("aria-checked", "true");
    expect(within(form).getByRole("textbox", { name: /Page concernée/ })).toHaveValue("/espace/agenda");
    expect(within(form).queryByRole("textbox", { name: /Votre e-mail/ })).not.toBeInTheDocument();
    expect(form).toHaveTextContent("Réponse à cyp@atelier.fr et dans « Mes demandes »");
    expect(screen.queryByRole("radiogroup", { name: "Vous êtes" })).not.toBeInTheDocument();

    await utilisateur.selectOptions(within(form).getByRole("combobox", { name: /Thème/ }), "agenda");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Sujet/ }), "Créneau en double");
    await utilisateur.type(within(form).getByRole("textbox", { name: /Votre message/ }), "Le même créneau apparaît deux fois.");
    await utilisateur.click(within(form).getByRole("button", { name: "Envoyer à Gloss" }));

    await utilisateur.click(await within(form).findByRole("link", { name: "Suivre ma demande" }));
    expect(adresse()).toBe("/espace/aide/demandes/d1");
    expect(params("support_envoyer")).toMatchObject({ p_type: "probleme", p_page: "/espace/agenda", p_email: null, p_nom: null });
  });

  it("liste ses demandes, avec les réponses non lues", async () => {
    sb.repondreRpc(
      "mes_demandes_support",
      ok([
        { id: "d1", numero: 1043, type: "probleme", theme: "agenda", sujet: "Créneau en double", statut: "repondue", created_at: "2026-11-20T10:00:00Z", reponses: 1, non_lue: true },
        { id: "d0", numero: 1001, type: "question", theme: "page", sujet: "Changer ma photo", statut: "resolue", created_at: "2026-11-02T10:00:00Z", reponses: 1, non_lue: false },
      ]),
    );
    rendre(AIDE, { route: "/espace/aide" });
    const premiere = await screen.findByRole("link", { name: /Créneau en double/ });
    expect(premiere).toHaveAttribute("href", "/espace/aide/demandes/d1");
    expect(premiere).toHaveTextContent("Réponse reçue");
    expect(premiere).toHaveTextContent("Nouvelle réponse");
    const seconde = screen.getByRole("link", { name: /Changer ma photo/ });
    expect(seconde).toHaveTextContent("Résolue");
    expect(seconde).not.toHaveTextContent("Nouvelle réponse");
  });
});

/* ------------------------------------------------------------------ */
/* Suivi d'une demande                                                 */
/* ------------------------------------------------------------------ */

const DEMANDE = {
  id: "d1",
  numero: 1043,
  type: "probleme",
  theme: "agenda",
  sujet: "Créneau en double",
  message: "Le même créneau apparaît deux fois.",
  page: "/espace/agenda",
  statut: "repondue",
  created_at: "2026-11-20T10:00:00Z",
  delai: "sous 24 heures",
  messages: [{ auteur: "equipe", contenu: "C'est corrigé, pouvez-vous vérifier ?", le: "2026-11-21T09:00:00Z" }],
};

describe("Suivi d'une demande", () => {
  beforeEach(() => connecter("pro"));

  it("affiche l'échange, la réponse de l'équipe signée, et permet de répondre", async () => {
    sb.repondreRpc("demande_support", ok(DEMANDE));
    const { utilisateur } = rendre(AIDE, { route: "/espace/aide/demandes/d1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Créneau en double" })).toBeInTheDocument();
    expect(screen.getByText("Demande n° 1043")).toBeInTheDocument();
    expect(params("demande_support")).toEqual({ p_id: "d1" });

    const echanges = screen.getByRole("list", { name: "Échanges" });
    const bulles = within(echanges).getAllByRole("listitem");
    expect(bulles).toHaveLength(2);
    expect(bulles[0]).toHaveTextContent("Page : /espace/agenda");
    expect(bulles[1]).toHaveTextContent("L'équipe Prestia");
    expect(bulles[1]).toHaveTextContent("C'est corrigé, pouvez-vous vérifier ?");

    await utilisateur.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(screen.getByText("Écrivez votre message avant de l'envoyer.")).toBeInTheDocument();
    await utilisateur.type(screen.getByRole("textbox", { name: /Répondre/ }), "Oui, tout est bon.");
    await utilisateur.click(screen.getByRole("button", { name: "Envoyer" }));
    await waitFor(() => expect(params("support_relancer")).toEqual({ p_id: "d1", p_message: "Oui, tout est bon." }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: /Répondre/ })).toHaveValue(""));
  });

  it("« C'est réglé » clôt la demande", async () => {
    sb.repondreRpc("demande_support", ok(DEMANDE));
    const { utilisateur } = rendre(AIDE, { route: "/espace/aide/demandes/d1" });
    await utilisateur.click(await screen.findByRole("button", { name: "C'est réglé, merci" }));
    await waitFor(() => expect(params("support_resoudre")).toEqual({ p_id: "d1" }));
  });

  it("sans réponse encore, Gloss rappelle le délai", async () => {
    sb.repondreRpc("demande_support", ok({ ...DEMANDE, statut: "nouvelle", messages: [] }));
    rendre(AIDE, { route: "/aide/demandes/d1" });
    expect(await screen.findByText(/L'équipe vous répond sous 24 heures, ici et par e-mail\./)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Ajouter une précision/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Aide et contact/ })).toHaveAttribute("href", "/aide");
  });

  it("demande d'un autre compte : introuvable", async () => {
    rendre(AIDE, { route: "/aide/demandes/inconnue" });
    expect(await screen.findByText("Demande introuvable")).toBeInTheDocument();
  });
});
