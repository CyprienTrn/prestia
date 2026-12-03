import { screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "@/components/AccountMenu";
import { RoutePro } from "@/components/auth/RoutePro";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { authFactice, COMPTES, connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const MON_PRO = { id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" };

/** Ligne profiles renvoyée par la base (null : pas de profil). */
function profilEnBase(role: "pro" | "client" | null) {
  sb.repondreTable(
    "profiles",
    ok(role ? { id: "x", full_name: "Cyp Durand", avatar_path: null, role, landing_page: null } : null),
  );
}

/** L'application réduite à l'essentiel : l'en-tête, l'espace protégé et les pages de renvoi. */
function application(route = "/") {
  return rendre(
    <Routes>
      <Route path="/" element={<AccountMenu />} />
      <Route path="/compte" element={<AccountMenu />} />
      <Route path="/espace" element={<RoutePro />}>
        <Route path="agenda" element={<h1>Agenda de test</h1>} />
        <Route path="messages" element={<h1>Messages de test</h1>} />
        <Route path="fidelite" element={<h1>Fidélité de test</h1>} />
      </Route>
      <Route path="/pros/:slug" element={<h1>Page publique de test</h1>} />
      <Route path="/acces-interdit" element={<h1>Accès interdit</h1>} />
      <Route path="/login" element={<h1>Connexion</h1>} />
    </Routes>,
    { route },
  );
}

beforeEach(() => {
  vi.mocked(getOrCreateMyPro).mockResolvedValue(MON_PRO as never);
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
});

const boutonEspace = () => screen.getByRole("link", { name: /^Mon espace/ });
const bulle = () => screen.getByRole("button", { name: /Ouvrir les actions du compte/ });

describe("Bouton « Mon espace » : il ouvre toujours l'espace", () => {
  it("un pro arrive sur son agenda", async () => {
    connecter("pro");
    profilEnBase("pro");
    const { utilisateur, adresse } = application();
    await utilisateur.click(boutonEspace());
    expect(await screen.findByRole("heading", { name: "Agenda de test" })).toBeInTheDocument();
    expect(adresse()).toBe("/espace/agenda");
  });

  it("même quand useAuth n'a pas chargé le profil (cas qui renvoyait à la page de départ)", async () => {
    connecter("pro");
    authFactice.etat = { ...authFactice.etat, profile: null };
    profilEnBase("pro");
    const { utilisateur, adresse } = application();
    await utilisateur.click(boutonEspace());
    expect(await screen.findByRole("heading", { name: "Agenda de test" })).toBeInTheDocument();
    expect(adresse()).toBe("/espace/agenda");
  });

  it("sans ligne profiles, le rôle choisi à l'inscription suffit, des deux côtés", async () => {
    connecter("pro");
    authFactice.etat = { ...authFactice.etat, profile: null };
    profilEnBase(null);
    const { utilisateur } = application();
    await utilisateur.click(boutonEspace());
    expect(await screen.findByRole("heading", { name: "Agenda de test" })).toBeInTheDocument();
  });

  it("si la lecture du profil échoue, l'espace s'ouvre quand même avec le rôle d'inscription", async () => {
    connecter("pro");
    sb.repondreTable("profiles", echec("permission denied for table profiles", "42501"));
    const { utilisateur } = application();
    await utilisateur.click(boutonEspace());
    expect(await screen.findByRole("heading", { name: "Agenda de test" })).toBeInTheDocument();
  });

  it("le profil de la base fait foi : un client qui a modifié son rôle d'inscription n'a ni bouton ni accès", async () => {
    connecter("client", {}, { user_metadata: { role: "pro" } });
    profilEnBase("client");
    application();
    await waitFor(() => expect(sb.requetes("profiles").length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByRole("link", { name: /^Mon espace/ })).not.toBeInTheDocument());

    application("/espace/agenda");
    expect(await screen.findByRole("heading", { name: "Accès interdit" })).toBeInTheDocument();
  });
});

describe("Route protégée de l'espace", () => {
  it("un client est renvoyé vers « accès interdit »", async () => {
    connecter("client");
    profilEnBase("client");
    const { adresse } = application("/espace/agenda");
    expect(await screen.findByRole("heading", { name: "Accès interdit" })).toBeInTheDocument();
    expect(adresse()).toBe("/acces-interdit");
  });

  it("sans session, direction la connexion", async () => {
    application("/espace/agenda");
    expect(await screen.findByRole("heading", { name: "Connexion" })).toBeInTheDocument();
  });

  it("pendant la vérification, un écran d'attente, sans redirection prématurée", async () => {
    connecter("client", {}, { user_metadata: { role: "pro" } });
    authFactice.etat = { ...authFactice.etat, profile: null };
    let repondre: (valeur: unknown) => void = () => {};
    sb.repondreTable("profiles", () => new Promise((r) => (repondre = r)) as never);
    const { adresse } = application("/espace/agenda");
    expect(screen.getByRole("status")).toHaveTextContent("Ouverture de votre espace…");
    expect(adresse()).toBe("/espace/agenda");

    await waitFor(() => expect(sb.requetes("profiles")).toHaveLength(1));
    repondre(ok({ id: "x", full_name: "Léa", avatar_path: null, role: "client", landing_page: null }));
    expect(await screen.findByRole("heading", { name: "Accès interdit" })).toBeInTheDocument();
  });
});

describe("Bulle du compte d'un pro", () => {
  async function ouvrirMenu(route = "/") {
    connecter("pro");
    profilEnBase("pro");
    const vue = application(route);
    await vue.utilisateur.click(bulle());
    return vue;
  }

  it("propose « Mon espace pro » en tête de liste", async () => {
    const { utilisateur, adresse } = await ouvrirMenu("/compte");
    const menu = screen.getByRole("menu");
    const items = within(menu).getAllByRole("menuitem").map((i) => i.textContent?.trim());
    expect(items[0]).toBe("Mon espace pro");
    await utilisateur.click(within(menu).getByRole("menuitem", { name: "Mon espace pro" }));
    expect(await screen.findByRole("heading", { name: "Agenda de test" })).toBeInTheDocument();
    expect(adresse()).toBe("/espace/agenda");
  });

  it.each([
    ["Agenda", "/espace/agenda", "Agenda de test"],
    ["Messages", "/espace/messages", "Messages de test"],
    ["Fidélité", "/espace/fidelite", "Fidélité de test"],
    ["Ma page publique", "/pros/atelier-cyp", "Page publique de test"],
  ])("le raccourci « %s » mène à %s", async (libelle, chemin, titre) => {
    const { utilisateur, adresse } = await ouvrirMenu();
    const raccourcis = screen.getByRole("group", { name: "Mon espace professionnel" });
    // « Ma page publique » attend la fiche pro avant de devenir un lien.
    await waitFor(() => expect(within(raccourcis).getByRole("menuitem", { name: new RegExp(libelle) })).toHaveAttribute("href", chemin));
    await utilisateur.click(within(raccourcis).getByRole("menuitem", { name: new RegExp(libelle) }));
    expect(await screen.findByRole("heading", { name: titre })).toBeInTheDocument();
    expect(adresse()).toBe(chemin);
  });

  it("« Ma page publique » attend la fiche pro au lieu d'envoyer ailleurs", async () => {
    vi.mocked(getOrCreateMyPro).mockReturnValue(new Promise(() => {}) as never);
    const { utilisateur, adresse } = await ouvrirMenu();
    const tuile = within(screen.getByRole("group", { name: "Mon espace professionnel" })).getByRole("menuitem", { name: /Ma page publique/ });
    expect(tuile).toHaveAttribute("aria-disabled", "true");
    expect(tuile).not.toHaveAttribute("href");
    await utilisateur.click(tuile);
    expect(adresse()).toBe("/");
  });

  it("un client n'a pas « Mon espace pro » dans sa bulle", async () => {
    connecter("client");
    profilEnBase("client");
    const { utilisateur } = application();
    await utilisateur.click(bulle());
    expect(within(screen.getByRole("menu")).queryByRole("menuitem", { name: "Mon espace pro" })).not.toBeInTheDocument();
  });
});

describe("Nouveau bouton « Mon espace »", () => {
  it("une icône de tableau de bord, sans capsule, et le nombre de messages non lus en pastille", async () => {
    connecter("pro");
    profilEnBase("pro");
    sb.repondreRpc(
      "mes_conversations",
      ok([
        {
          id: "c1",
          mon_role: "pro",
          interlocuteur_id: COMPTES.client.id,
          interlocuteur_nom: "Léa",
          interlocuteur_avatar: null,
          pro_slug: null,
          pro_teinte: null,
          created_at: "2026-11-20T10:00:00Z",
          dernier_message_at: "2026-11-21T10:00:00Z",
          apercu: "Bonjour",
          dernier_auteur_est_moi: false,
          non_lus: 3,
          bloquee: false,
          bloquee_par_moi: false,
          lu_par_autre_at: null,
        },
      ]),
    );
    application();
    await waitFor(() => expect(boutonEspace()).toHaveAccessibleName("Mon espace, 3 messages non lus"));
    expect(boutonEspace()).toHaveTextContent("3");
    expect(boutonEspace().querySelector(".rounded-t-full")).toBeNull();
    expect(boutonEspace()).toHaveAttribute("href", "/espace/agenda");
  });
});

describe("Au rechargement : le bouton « Mon espace » ne clignote pas", () => {
  /** Table profiles qui ne répond qu'à la demande, pour observer l'affichage pendant la lecture. */
  function lectureEnAttente() {
    let repondre: (valeur: unknown) => void = () => {};
    sb.repondreTable("profiles", () => new Promise((r) => (repondre = r)) as never);
    return async (role: "pro" | "client" | null) => {
      await waitFor(() => expect(sb.requetes("profiles").length).toBeGreaterThan(0));
      repondre(ok(role ? { id: "x", full_name: "Cyp Durand", avatar_path: null, role, landing_page: null } : null));
    };
  }
  const visible = () => screen.queryByRole("link", { name: /^Mon espace/ }) !== null;

  it("pro : visible tout de suite et le reste", async () => {
    connecter("pro");
    const repondre = lectureEnAttente();
    application();
    expect(visible()).toBe(true);
    await repondre("pro");
    await new Promise((r) => setTimeout(r, 50));
    expect(visible()).toBe(true);
  });

  it("profil client dans la base, rôle d'inscription pro : jamais affiché, même pendant la lecture", async () => {
    connecter("client", {}, { user_metadata: { role: "pro" } });
    const repondre = lectureEnAttente();
    application();
    expect(visible()).toBe(false);
    await repondre("client");
    await new Promise((r) => setTimeout(r, 50));
    expect(visible()).toBe(false);
  });

  it("sans profil chargé par useAuth, le rôle d'inscription sert d'attente et la base le confirme", async () => {
    connecter("pro");
    authFactice.etat = { ...authFactice.etat, profile: null };
    const repondre = lectureEnAttente();
    application();
    expect(visible()).toBe(true);
    await repondre("pro");
    await new Promise((r) => setTimeout(r, 50));
    expect(visible()).toBe(true);
  });
});
