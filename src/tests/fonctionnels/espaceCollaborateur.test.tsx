import { screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { AccountMenu } from "@/components/AccountMenu";
import { AgendaCollaborateurPage } from "@/pages/collaborateur/AgendaCollaborateurPage";
import { ClientsCollaborateurPage, FicheClientCollaborateurPage } from "@/pages/collaborateur/ClientsCollaborateurPage";
import { EspaceCollaborateur } from "@/pages/collaborateur/EspaceCollaborateur";
import { RejoindreEquipePage } from "@/pages/RejoindreEquipePage";
import { cheminSuite } from "@/lib/compte";
import { connecter, deconnecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const MOI = {
  id: "lea",
  prenom: "Léa",
  nom: "Bernard",
  couleur: "#2F7A6B",
  en_service: true,
  horaires_semaine: null,
  atelier: { nom: "Atelier Cyp", slug: "atelier-cyp" },
};

/** Cette semaine, le jour dit (0 = lundi), à l'heure dite. */
const cetteSemaine = (jour: number, h: number) => {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + jour);
  return d.toISOString();
};

function ouvrirEspace(route = "/collaborateur") {
  return rendre(
    <Routes>
      <Route path="/collaborateur" element={<EspaceCollaborateur />}>
        <Route index element={<AgendaCollaborateurPage />} />
        <Route path="clients" element={<ClientsCollaborateurPage />} />
        <Route path="clients/:id" element={<FicheClientCollaborateurPage />} />
      </Route>
      <Route path="*" element={null} />
    </Routes>,
    { route },
  );
}

beforeEach(() => {
  connecter("client", { full_name: "Léa Bernard" }, { email: "lea@equipe.fr" });
  sb.repondreRpc("mon_equipe", ok(MOI));
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
  sb.repondreTable("profiles", ok({ id: "x", full_name: "Léa Bernard", avatar_path: null, role: "client", landing_page: null }));
});

describe("Espace collaborateur : agenda", () => {
  it("affiche ses rendez-vous de la semaine, avec le client, la note et l'appel", async () => {
    sb.repondreRpc("mon_agenda_equipe", ok([
      { id: "r1", debut: cetteSemaine(1, 14), fin: cetteSemaine(1, 15), prestation_nom: "Manucure", cliente_id: "c1", cliente_nom: "Inès Petit", cliente_telephone: "06 12 34 56 78", note: "Forme amande", options_choisies: [{ nom: "Nail art", quantite: 2 }], prix_centimes: 3000, statut: "confirme" },
      { id: "r2", debut: cetteSemaine(3, 10), fin: cetteSemaine(3, 11), prestation_nom: "Pose gel", cliente_id: null, cliente_nom: "Zoé", cliente_telephone: "", note: null, options_choisies: [], prix_centimes: 5500, statut: "annule" },
    ]));
    ouvrirEspace();
    expect(await screen.findByRole("heading", { name: "Bonjour Léa" })).toBeInTheDocument();
    expect(screen.getAllByText("Équipe de Atelier Cyp")[0]).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Inès Petit" })).toHaveAttribute("href", "/collaborateur/clients/c1");
    expect(screen.getByText("« Forme amande »")).toBeInTheDocument();
    expect(screen.getByText("+ Nail art × 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Appeler" })).toHaveAttribute("href", "tel:0612345678");
    expect(screen.queryByText("Zoé")).not.toBeInTheDocument();
    expect(screen.getByText(/1 rendez-vous · Vous suivez les horaires du salon\./)).toBeInTheDocument();
    const params = sb.appelsRpc("mon_agenda_equipe")[0].params as { p_debut: string; p_fin: string };
    expect(Date.parse(params.p_fin) - Date.parse(params.p_debut)).toBeGreaterThanOrEqual(7 * 86_400_000 - 3_600_000);
  });

  it("semaine suivante", async () => {
    sb.repondreRpc("mon_agenda_equipe", ok([]));
    const { utilisateur } = ouvrirEspace();
    expect(await screen.findByText("Aucun rendez-vous cette semaine.")).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Semaine suivante" }));
    await waitFor(() => expect(sb.appelsRpc("mon_agenda_equipe")).toHaveLength(2));
  });

  it("pas d'équipe : l'espace l'explique", async () => {
    sb.repondreRpc("mon_equipe", ok(null));
    ouvrirEspace();
    expect(await screen.findByText("Espace réservé aux équipes")).toBeInTheDocument();
    expect(sb.appelsRpc("mon_agenda_equipe")).toHaveLength(0);
  });

  it("accès suspendu : rien n'est chargé", async () => {
    sb.repondreRpc("mon_equipe", ok({ ...MOI, en_service: false }));
    ouvrirEspace();
    expect(await screen.findByText("Votre accès est suspendu")).toBeInTheDocument();
    expect(screen.getByText(/Rapprochez-vous du titulaire de Atelier Cyp/)).toBeInTheDocument();
    expect(sb.appelsRpc("mon_agenda_equipe")).toHaveLength(0);
  });
});

describe("Espace collaborateur : clients", () => {
  it("liste ses clients, filtre, et ouvre une fiche sans les notes privées", async () => {
    sb.repondreRpc("mes_clients_equipe", ok([
      { id: "c1", nom_complet: "Inès Petit", telephone: "0612345678", nb_rendez_vous: 3, dernier: "2026-11-10T10:00:00Z", prochain: null },
      { id: "c2", nom_complet: "Éloïse Martin", telephone: "0699999999", nb_rendez_vous: 1, dernier: null, prochain: "2026-12-20T13:00:00Z" },
    ]));
    sb.repondreRpc("fiche_client_equipe", ok({
      id: "c2",
      prenom: "Éloïse",
      nom: "Martin",
      email: "eloise@exemple.fr",
      telephone: "06 99 99 99 99",
      fiche_technique: { forme: "Amande", techniques: ["Gel", "Nail art"], sensibilites: "Peau sensible" },
      rendez_vous: [{ id: "r9", debut: "2026-12-20T13:00:00Z", prestation_nom: "Pose gel", note: "", statut: "confirme" }],
    }));
    const { utilisateur, adresse } = ouvrirEspace("/collaborateur/clients");
    expect(await screen.findByRole("link", { name: /Inès Petit/ })).toBeInTheDocument();
    expect(screen.getByText(/Prochain rendez-vous :/)).toBeInTheDocument();
    await utilisateur.type(screen.getByRole("searchbox", { name: "Rechercher un client" }), "eloise");
    expect(screen.queryByRole("link", { name: /Inès Petit/ })).not.toBeInTheDocument();
    await utilisateur.click(screen.getByRole("link", { name: /Éloïse Martin/ }));
    expect(adresse()).toBe("/collaborateur/clients/c2");

    expect(await screen.findByRole("heading", { name: "Éloïse Martin" })).toBeInTheDocument();
    const technique = within(screen.getByRole("region", { name: "Fiche technique" }));
    expect(technique.getByText("Amande")).toBeInTheDocument();
    expect(technique.getByText("Gel, Nail art")).toBeInTheDocument();
    expect(technique.getByText("Peau sensible")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "06 99 99 99 99" })).toHaveAttribute("href", "tel:0699999999");
    expect(screen.queryByText(/notes/i)).not.toBeInTheDocument();
    expect(sb.appelsRpc("fiche_client_equipe")[0].params).toEqual({ p_cliente_id: "c2" });
  });

  it("fiche d'un client qu'il ne reçoit pas : refusée", async () => {
    sb.repondreRpc("fiche_client_equipe", echec("acces_refuse", "P0001"));
    ouvrirEspace("/collaborateur/clients/autre");
    expect(await screen.findByRole("alert")).toHaveTextContent("Cet espace est réservé aux membres d'une équipe.");
  });
});

describe("Invitation dans l'équipe", () => {
  const INVITATION = { atelier: "Atelier Cyp", prenom: "Léa", email: "l***@equipe.fr", expire_le: "2026-12-16T10:00:00Z" };
  const ouvrir = () => rendre(<RejoindreEquipePage />, { route: "/rejoindre/abc123", chemin: "/rejoindre/:cle" });

  it("lien inconnu ou expiré", async () => {
    sb.repondreRpc("invitation_equipe", ok(null));
    ouvrir();
    expect(await screen.findByRole("heading", { name: "Ce lien n'est plus valable" })).toBeInTheDocument();
  });

  it("sans compte connecté : se connecter ou s'inscrire, puis revenir ici", async () => {
    deconnecter();
    sb.repondreRpc("invitation_equipe", ok(INVITATION));
    ouvrir();
    expect(await screen.findByRole("heading", { name: "Rejoignez l'équipe de Atelier Cyp" })).toBeInTheDocument();
    expect(screen.getByText(/Invitation envoyée à l\*\*\*@equipe\.fr/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", "/login?suite=%2Frejoindre%2Fabc123");
    expect(screen.getByRole("link", { name: "Créer mon compte" })).toHaveAttribute("href", "/register?suite=%2Frejoindre%2Fabc123");
  });

  it("connecté : rejoint l'équipe et arrive dans son espace", async () => {
    sb.repondreRpc("invitation_equipe", ok(INVITATION));
    sb.repondreRpc("rejoindre_equipe", ok({ collaborateur_id: "lea", prenom: "Léa" }));
    const { utilisateur, adresse } = ouvrir();
    await utilisateur.click(await screen.findByRole("button", { name: "Rejoindre l'équipe" }));
    await waitFor(() => expect(adresse()).toBe("/collaborateur"));
    expect(sb.appelsRpc("rejoindre_equipe")[0].params).toEqual({ p_cle: "abc123" });
  });

  it("connecté avec une autre adresse : explication et changement de compte", async () => {
    sb.repondreRpc("invitation_equipe", ok(INVITATION));
    sb.repondreRpc("rejoindre_equipe", echec("email_different", "P0001"));
    const { utilisateur } = ouvrir();
    await utilisateur.click(await screen.findByRole("button", { name: "Rejoindre l'équipe" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ce lien a été envoyé à une autre adresse e-mail.");
    expect(screen.getByRole("alert")).toHaveTextContent("Vous êtes connecté avec lea@equipe.fr.");
    expect(screen.getByRole("button", { name: "Changer de compte" })).toBeInTheDocument();
  });
});

describe("Accès à l'espace équipe", () => {
  it("le menu du compte mène à l'espace équipe d'un collaborateur", async () => {
    const { utilisateur } = rendre(<AccountMenu />);
    await utilisateur.click(screen.getByRole("button", { name: /^Ouvrir les actions du compte/ }));
    expect(await screen.findByRole("menuitem", { name: /Mon espace équipe/ })).toHaveAttribute("href", "/collaborateur");
  });

  it("le menu d'un client sans équipe ne le propose pas", async () => {
    sb.repondreRpc("mon_equipe", ok(null));
    const { utilisateur } = rendre(<AccountMenu />);
    await utilisateur.click(screen.getByRole("button", { name: /^Ouvrir les actions du compte/ }));
    await screen.findByRole("menuitem", { name: "Paramètres du compte" });
    expect(screen.queryByRole("menuitem", { name: /Mon espace équipe/ })).not.toBeInTheDocument();
  });

  it("le retour après connexion n'accepte que des chemins internes", () => {
    expect(cheminSuite("?suite=%2Frejoindre%2Fabc")).toBe("/rejoindre/abc");
    expect(cheminSuite("?suite=https%3A%2F%2Fpirate.example")).toBeNull();
    expect(cheminSuite("?suite=%2F%2Fpirate.example")).toBeNull();
    expect(cheminSuite("")).toBeNull();
  });
});
