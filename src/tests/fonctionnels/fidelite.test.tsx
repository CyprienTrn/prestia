import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CarteFidelite } from "@/components/fidelite/CarteFidelite";
import { MesCartesPage } from "@/pages/MesCartesPage";
import { FidelitePage } from "@/pages/espace/FidelitePage";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { ligneCarte } from "@/tests/outils/fabriques";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const sansInsecables = (texte: string | null | undefined) => (texte ?? "").replace(/[  ]/g, " ");

beforeEach(() => {
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" } as never);
});

/* ================================================================== */
/* La carte                                                            */
/* ================================================================== */

describe("Carte de fidélité", () => {
  const apparence = { nom: "Le Cercle", atelier: "Atelier Cyp", couleur: "#7A2E4D", motif: "capsules" as const, mode: "points" as const, tamponsCarte: 10 };
  const recompenses = [
    { titre: "5 € de réduction", seuil: 100 },
    { titre: "Prestation offerte : Remplissage gel", seuil: 300 },
  ];

  it("se décrit pour les lecteurs d'écran : programme, atelier, titulaire et solde", () => {
    rendre(<CarteFidelite apparence={apparence} titulaire="Léa Martin" numero="AB12 CD34" solde={120} recompenses={recompenses} regle="1 point par euro" />);
    expect(screen.getByRole("img", { name: "Le Cercle, Atelier Cyp. Carte de Léa Martin : 120 pts." })).toBeInTheDocument();
    expect(screen.getAllByText("AB12 CD34").length).toBeGreaterThan(0);
    // La légende annonce la prochaine récompense à atteindre.
    expect(screen.getAllByText((_, el) => sansInsecables(el?.textContent) === "Encore 180 pts · Prestation offerte : Remplissage gel").length).toBeGreaterThan(0);
  });

  it("quand tout est atteint, annonce le nombre de récompenses à utiliser", () => {
    rendre(<CarteFidelite apparence={apparence} titulaire="Léa" numero="X" solde={450} recompenses={recompenses} regle="" />);
    expect(screen.getAllByText("2 récompenses à utiliser").length).toBeGreaterThan(0);
  });

  it("en mode tampons, compte les cases sans dépasser la carte", () => {
    rendre(
      <CarteFidelite apparence={{ ...apparence, mode: "tampons", tamponsCarte: 8 }} titulaire="Léa" numero="X" solde={11} recompenses={[]} regle="" />,
    );
    expect(screen.getByRole("img", { name: /8 tampons sur 8/ })).toBeInTheDocument();
  });

  it("se retourne pour lire les règles au verso", async () => {
    const { utilisateur } = rendre(
      <CarteFidelite apparence={apparence} titulaire="Léa" numero="X" solde={0} recompenses={recompenses} regle="1 point par euro dépensé" />,
    );
    const bouton = screen.getByRole("button", { name: "Retourner la carte" });
    expect(bouton).toHaveAttribute("aria-pressed", "false");
    await utilisateur.click(bouton);
    expect(screen.getByRole("button", { name: "Voir le recto" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByText(/1 point par euro dépensé/).length).toBeGreaterThan(0);
  });

  it("n'a pas de bouton de retournement quand la carte est figée", () => {
    rendre(<CarteFidelite apparence={apparence} titulaire="Léa" numero="X" solde={0} recompenses={[]} regle="" retournable={false} />);
    expect(screen.queryByRole("button", { name: "Retourner la carte" })).not.toBeInTheDocument();
  });
});

/* ================================================================== */
/* Mes cartes (client)                                                 */
/* ================================================================== */

describe("Mes cartes de fidélité", () => {
  it("demande de se connecter sans session", async () => {
    const { utilisateur, adresse } = rendre(<MesCartesPage />, { route: "/fidelite" });
    expect(screen.getByText("Connectez-vous pour voir vos cartes")).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(adresse()).toBe("/login");
    expect(sb.appelsRpc("mes_cartes_fidelite")).toHaveLength(0);
  });

  it("annonce l'absence de carte", async () => {
    connecter("client");
    sb.repondreRpc("mes_cartes_fidelite", ok([]));
    rendre(<MesCartesPage />, { route: "/fidelite" });
    expect(await screen.findByText("Pas encore de carte")).toBeInTheDocument();
  });

  it("montre la progression vers chaque récompense", async () => {
    connecter("client");
    sb.repondreRpc("mes_cartes_fidelite", ok([ligneCarte({ solde: 120 })]));
    rendre(<MesCartesPage />, { route: "/fidelite" });
    const section = await screen.findByRole("region", { name: "Vos récompenses" });
    const [remise, prestation] = within(section).getAllByRole("listitem");
    expect(sansInsecables(remise.textContent)).toMatch(/Disponible · 100 pts/);
    expect(within(remise).getByRole("button", { name: "Utiliser" })).toBeInTheDocument();
    expect(sansInsecables(prestation.textContent)).toMatch(/Encore 180 pts \(sur 300 pts\)/);
    expect(within(prestation).queryByRole("button", { name: "Utiliser" })).not.toBeInTheDocument();
  });

  it("utiliser une récompense crée un bon avec son code", async () => {
    connecter("client");
    let carte = ligneCarte({ id: "carte-1", solde: 120 });
    sb.repondreRpc("mes_cartes_fidelite", () => ok([carte]));
    sb.repondreRpc("fidelite_activer_recompense", () => {
      carte = { ...carte, solde: 20, bons: [{ id: "bon-1", titre: "5 € de réduction", points: 100, code: "X7K2P9", statut: "actif", created_at: new Date().toISOString(), utilise_at: null }] };
      return ok("bon-1");
    });
    const { utilisateur } = rendre(<MesCartesPage />, { route: "/fidelite" });
    await utilisateur.click(await screen.findByRole("button", { name: "Utiliser" }));

    expect(screen.getByText("Utiliser cette récompense ?")).toBeInTheDocument();
    expect(sansInsecables(screen.getByText(/seront déduits de votre carte/).textContent)).toMatch(/100 pts seront déduits.*il vous en restera 20 pts/);
    await utilisateur.click(screen.getByRole("button", { name: "Obtenir mon bon" }));

    expect(await screen.findByText(/Votre bon est prêt/)).toBeInTheDocument();
    expect(screen.getAllByText("X7K2P9").length).toBeGreaterThan(0);
    expect(sb.appelsRpc("fidelite_activer_recompense")[0].params).toEqual({ p_carte_id: "carte-1", p_recompense_id: "r-100" });
  });

  it("garde le panneau ouvert et explique un refus", async () => {
    connecter("client");
    sb.repondreRpc("mes_cartes_fidelite", ok([ligneCarte({ solde: 120 })]));
    sb.repondreRpc("fidelite_activer_recompense", echec("points_insuffisants"));
    const { utilisateur } = rendre(<MesCartesPage />, { route: "/fidelite" });
    await utilisateur.click(await screen.findByRole("button", { name: "Utiliser" }));
    await utilisateur.click(screen.getByRole("button", { name: "Obtenir mon bon" }));
    expect(await screen.findByText("Le solde de la carte ne suffit pas pour cette récompense.")).toBeInTheDocument();
    expect(screen.getByText("Utiliser cette récompense ?")).toBeInTheDocument();
  });

  it("passe d'une carte à l'autre", async () => {
    connecter("client");
    sb.repondreRpc(
      "mes_cartes_fidelite",
      ok([ligneCarte({ id: "k1" }), ligneCarte({ id: "k2", titulaire: "Léa M.", pro: { id: "pro-2", nom: "Studio Zoé", slug: "studio-zoe" } })]),
    );
    const { utilisateur } = rendre(<MesCartesPage />, { route: "/fidelite" });
    const onglets = await screen.findByRole("tablist", { name: "Vos cartes" });
    expect(within(onglets).getByRole("tab", { name: /Atelier Cyp/ })).toHaveAttribute("aria-selected", "true");
    await utilisateur.click(within(onglets).getByRole("tab", { name: /Studio Zoé/ }));
    expect(within(onglets).getByRole("tab", { name: /Studio Zoé/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("img", { name: /Studio Zoé/ })).toBeInTheDocument();
  });
});

/* ================================================================== */
/* Espace pro : programme et récompenses                               */
/* ================================================================== */

describe("Programme de fidélité du pro", () => {
  function baseVide(programme: Record<string, unknown> | null = null) {
    let enregistre = programme;
    sb.repondreTable("fidelite_programmes", (r: RequeteTable) => {
      if (r.action === "upsert") {
        enregistre = { ...(r.valeurs as object) };
        return ok(enregistre);
      }
      return ok(enregistre);
    });
    sb.repondreTable("fidelite_recompenses", ok([]));
    sb.repondreTable("prestations", ok([{ id: "presta-1", nom: "Pose complète gel", prix_centimes: 5500, points_fidelite: null }]));
    sb.repondreTable("fidelite_cartes", ok([]));
    sb.repondreRpc("fidelite_synchroniser", ok(0));
  }

  it("active le programme et l'enregistre", async () => {
    connecter("pro");
    baseVide();
    const { utilisateur } = rendre(<FidelitePage />, { route: "/espace/fidelite" });
    const interrupteur = await screen.findByRole("switch", { name: /Programme en pause/ });
    await utilisateur.click(interrupteur);
    expect(screen.getByRole("switch", { name: /Programme actif/ })).toHaveAttribute("aria-checked", "true");

    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer le programme" }));
    await waitFor(() => expect(sb.requetes("fidelite_programmes").some((r) => r.action === "upsert")).toBe(true));
    const valeurs = sb.requetes("fidelite_programmes").find((r) => r.action === "upsert")!.valeurs as Record<string, unknown>;
    expect(valeurs).toMatchObject({ pro_id: "pro-1", actif: true, mode: "points", points_par_euro: 1 });
    // Activer crédite tout de suite les rendez-vous terminés.
    await waitFor(() => expect(sb.appelsRpc("fidelite_synchroniser").length).toBeGreaterThan(0));
  });

  it("refuse un programme qui ne rapporte rien", async () => {
    connecter("pro");
    baseVide();
    const { utilisateur } = rendre(<FidelitePage />, { route: "/espace/fidelite" });
    const parEuro = await screen.findByLabelText("Points par euro dépensé");
    await utilisateur.clear(parEuro);
    await utilisateur.type(parEuro, "0");
    expect(screen.getAllByText("Choisissez au moins une façon de gagner des points.").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Enregistrer le programme" })).toBeDisabled();
  });

  it("ajoute une récompense « prestation offerte »", async () => {
    connecter("pro");
    baseVide();
    const { utilisateur } = rendre(<FidelitePage />, { route: "/espace/fidelite" });
    await utilisateur.click(await screen.findByRole("button", { name: /^Ajouter/ }));
    expect(screen.getByText("Nouvelle récompense")).toBeInTheDocument();

    await utilisateur.click(screen.getByRole("radio", { name: /^Prestation offerte/ }));
    expect(screen.getByText("Prestation offerte : Pose complète gel")).toBeInTheDocument();
    const seuil = screen.getByLabelText("Débloquée à partir de");
    await utilisateur.clear(seuil);
    await utilisateur.type(seuil, "250");
    await utilisateur.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(sb.requetes("fidelite_recompenses").some((r) => r.action === "upsert")).toBe(true));
    expect(sb.requetes("fidelite_recompenses").find((r) => r.action === "upsert")!.valeurs).toMatchObject({
      pro_id: "pro-1",
      type: "prestation_offerte",
      seuil: 250,
      prestation_id: "presta-1",
      actif: true,
    });
    expect(screen.queryByText("Nouvelle récompense")).not.toBeInTheDocument();
  });

  it("vérifie la récompense avant de l'enregistrer", async () => {
    connecter("pro");
    baseVide();
    const { utilisateur } = rendre(<FidelitePage />, { route: "/espace/fidelite" });
    await utilisateur.click(await screen.findByRole("button", { name: /^Ajouter/ }));
    await utilisateur.click(screen.getByRole("radio", { name: /^Cadeau/ }));
    expect(screen.getByText("Décrivez ce qui est offert.")).toBeInTheDocument();
    const seuil = screen.getByLabelText("Débloquée à partir de");
    await utilisateur.clear(seuil);
    expect(screen.getByText("Indiquez un nombre entier supérieur à zéro.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  });

  it("annonce les visites créditées à l'ouverture d'un programme actif", async () => {
    connecter("pro");
    baseVide({ pro_id: "pro-1", actif: true, nom: "Le Cercle", mode: "points", points_par_euro: 1 });
    sb.repondreRpc("fidelite_synchroniser", ok(2));
    rendre(<FidelitePage />, { route: "/espace/fidelite" });
    expect(await screen.findByText("2 visites créditées depuis votre dernier passage.")).toBeInTheDocument();
  });
});
