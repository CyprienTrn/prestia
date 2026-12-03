import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "@/components/AccountMenu";
import { EspaceNav } from "@/components/espace/EspaceNav";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { authFactice, connecter } from "@/tests/outils/authFactice";
import { ligneConversation } from "@/tests/outils/fabriques";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

// Seule la création de la fiche pro est remplacée ; le reste du service reste celui du projet.
vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const MON_PRO = { id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D", joursOuverts: [2, 3, 4, 5, 6], heureOuverture: 9, heureFermeture: 19 };

beforeEach(() => {
  vi.mocked(getOrCreateMyPro).mockResolvedValue(MON_PRO as never);
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
});

const bulle = () => screen.getByRole("button", { name: /Ouvrir les actions du compte/ });

describe("Menu du compte dans l'en-tête", () => {
  it("un pro a le bouton « Mon espace », la cloche et les raccourcis de l'espace", async () => {
    connecter("pro");
    const { utilisateur } = rendre(<AccountMenu />);

    expect(screen.getByRole("link", { name: "Mon espace" })).toHaveAttribute("href", "/espace/agenda");
    expect(screen.getByRole("button", { name: /^Notifications/ })).toBeInTheDocument();
    expect(bulle()).toHaveTextContent("C");

    await utilisateur.click(bulle());
    const menu = screen.getByRole("menu");
    const raccourcis = within(menu).getByRole("group", { name: "Mon espace professionnel" });
    expect(within(raccourcis).getAllByRole("menuitem").map((l) => l.textContent?.trim())).toEqual(
      expect.arrayContaining(["Agenda", "Messages", "Ma page publique", "Fidélité"]),
    );
    await waitFor(() => expect(within(raccourcis).getByRole("menuitem", { name: /Ma page publique/ })).toHaveAttribute("href", "/pros/atelier-cyp"));
    expect(within(menu).getByText("Pro")).toBeInTheDocument();
  });

  it("un client n'a ni bouton « Mon espace » ni fiche pro créée", async () => {
    connecter("client");
    const { utilisateur } = rendre(<AccountMenu />);
    expect(screen.queryByRole("link", { name: "Mon espace" })).not.toBeInTheDocument();
    expect(bulle()).toHaveTextContent("L");

    await utilisateur.click(bulle());
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /Mes cartes de fidélité/ })).toHaveAttribute("href", "/fidelite");
    expect(within(menu).getByRole("menuitem", { name: /Messages/ })).toHaveAttribute("href", "/messages");
    expect(within(menu).queryByRole("group", { name: "Mon espace professionnel" })).not.toBeInTheDocument();
    // getOrCreateMyPro créerait une fiche pro : jamais appelé pour un client.
    expect(getOrCreateMyPro).not.toHaveBeenCalled();
  });

  it("reconnaît un pro par son inscription même si le profil n'est pas encore chargé", () => {
    connecter("pro");
    authFactice.etat = { ...authFactice.etat, profile: null };
    rendre(<AccountMenu />);
    expect(screen.getByRole("link", { name: "Mon espace" })).toBeInTheDocument();
  });

  it("l'initiale vient du nom, puis de l'e-mail", () => {
    connecter("client", { full_name: "" });
    rendre(<AccountMenu />);
    expect(bulle()).toHaveTextContent("L");
    expect(bulle()).toHaveAccessibleName(/Mon compte/);
  });

  it("les messages non lus s'affichent sur « Mon espace » pour un pro, sur la bulle pour ses messages de client", async () => {
    connecter("pro");
    sb.repondreRpc(
      "mes_conversations",
      ok([ligneConversation({ mon_role: "pro", non_lus: 2 }), ligneConversation({ mon_role: "client", non_lus: 1, interlocuteur_nom: "Studio Zoé" })]),
    );
    rendre(<AccountMenu />);
    await waitFor(() => expect(screen.getByRole("link", { name: "Mon espace, 2 messages non lus" })).toBeInTheDocument());
    expect(bulle()).toHaveAccessibleName(/\(1 message non lu\)/);
  });

  it("le lien de la page publique transmet son origine au bouton retour", async () => {
    connecter("pro");
    const { utilisateur, adresse } = rendre(<AccountMenu />, { route: "/espace/agenda" });
    await utilisateur.click(bulle());
    const lien = await screen.findByRole("menuitem", { name: /Ma page publique/ });
    await waitFor(() => expect(lien).toHaveAttribute("href", "/pros/atelier-cyp"));
    await utilisateur.click(lien);
    expect(adresse()).toBe("/pros/atelier-cyp");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("se ferme avec Échap et en cliquant à l'extérieur", async () => {
    connecter("client");
    const { utilisateur } = rendre(<AccountMenu />);
    await utilisateur.click(bulle());
    await utilisateur.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await utilisateur.click(bulle());
    await utilisateur.click(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("la déconnexion ramène à l'accueil", async () => {
    connecter("client");
    const signOut = vi.fn(async () => {});
    authFactice.etat = { ...authFactice.etat, signOut };
    const { utilisateur, adresse } = rendre(<AccountMenu />, { route: "/compte" });
    await utilisateur.click(bulle());
    await utilisateur.click(screen.getByRole("menuitem", { name: /Déconnexion|Se déconnecter/ }));
    expect(signOut).toHaveBeenCalled();
    expect(adresse()).toBe("/");
  });
});

describe("Navigation de l'espace pro", () => {
  it("liste toutes les sections, page publique comprise", async () => {
    connecter("pro");
    rendre(<EspaceNav />, { route: "/espace/agenda" });
    const nav = screen.getByRole("navigation", { name: "Espace professionnel" });
    await waitFor(() => expect(within(nav).getByRole("link", { name: /Ma page publique/ })).toHaveAttribute("href", "/pros/atelier-cyp"));
    const libelles = within(nav).getAllByRole("link").map((l) => l.textContent?.trim());
    expect(libelles).toEqual(
      expect.arrayContaining(["Agenda", "Messages", "Prestations", "Horaires et congés", "Portfolio", "Fidélité", "Ma page publique", "Personnaliser ma page", "Réglages", "Marketplace"]),
    );
    // Juste après la page publique, dont elle est le réglage avancé.
    expect(libelles.indexOf("Personnaliser ma page")).toBe(libelles.indexOf("Ma page publique") + 1);
    expect(within(nav).getByRole("link", { name: "Personnaliser ma page" })).toHaveAttribute("href", "/espace/personnaliser");
  });

  it("« Personnaliser ma page » est marqué comme section courante dans l'éditeur", () => {
    connecter("pro");
    rendre(<EspaceNav />, { route: "/espace/personnaliser" });
    const nav = screen.getByRole("navigation", { name: "Espace professionnel" });
    expect(within(nav).getByRole("link", { name: "Personnaliser ma page" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Réglages" })).not.toHaveAttribute("aria-current");
  });

  it("la section courante est marquée, sous-pages comprises", () => {
    connecter("pro");
    rendre(<EspaceNav />, { route: "/espace/messages/conv-1" });
    const nav = screen.getByRole("navigation", { name: "Espace professionnel" });
    expect(within(nav).getByRole("link", { name: /Messages/ })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Agenda" })).not.toHaveAttribute("aria-current");
    // La marketplace (« / ») n'est jamais active depuis l'espace.
    expect(within(nav).getByRole("link", { name: "Marketplace" })).not.toHaveAttribute("aria-current");
  });

  it("affiche le nombre de messages reçus en tant que pro", async () => {
    connecter("pro");
    sb.repondreRpc("mes_conversations", ok([ligneConversation({ mon_role: "pro", non_lus: 3 }), ligneConversation({ mon_role: "client", non_lus: 4 })]));
    rendre(<EspaceNav />, { route: "/espace/agenda" });
    const nav = screen.getByRole("navigation", { name: "Espace professionnel" });
    await waitFor(() => expect(within(nav).getByRole("link", { name: /Messages/ })).toHaveTextContent("3 messages non lus"));
  });

  it("a sa propre cloche et la bulle du compte", () => {
    connecter("pro");
    rendre(<EspaceNav />, { route: "/espace/agenda" });
    expect(screen.getByRole("button", { name: /^Notifications/ })).toBeInTheDocument();
    expect(bulle()).toBeInTheDocument();
    // Dans la navigation, pas de second bouton « Mon espace ».
    expect(screen.queryByRole("link", { name: /^Mon espace/ })).not.toBeInTheDocument();
  });
});
