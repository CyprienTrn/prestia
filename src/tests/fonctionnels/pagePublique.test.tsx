import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PagePublique } from "@/pages/public/PagePublique";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

/** Réponse de la fonction page_publique pour « atelier-cyp ». */
const PAGE = {
  page: {
    pro_id: "pro-1",
    slug: "atelier-cyp",
    nom_atelier: "Atelier Cyp",
    description: "Poses gel et nail art minimaliste.",
    specialites: ["Gel", "Nail art"],
    telephone: null,
    instagram: null,
    type_lieu: "domicile",
    ville: "Tours",
    quartier: "Tours Nord",
    adresse: null,
    code_postal: null,
    rayon_km: null,
    teinte: "#7A2E4D",
    delai_min_heures: 2,
    horizon_jours: 60,
    pas_creneaux_minutes: 30,
    battement_minutes: 15,
    annulation_delai_heures: 24,
    annulation_en_ligne: true,
    acompte_annulation: "conserve",
    politique_texte: "",
  },
  semaine: { jours_ouverts: [2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 19 },
  prestations: [{ id: "presta-1", nom: "Pose complète gel", description: "", duree_minutes: 90, prix_centimes: 5500, categorie: "Gel", options: [] }],
  exceptions: [],
  occupes: [],
  realisations: [],
};

const MON_PRO = { id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" };
const AUTRE_PRO = { id: "pro-2", nom: "Studio Zoé", slug: "studio-zoe", teinte: "#47735C" };

beforeEach(() => {
  sb.repondreRpc("page_publique", (p) => ok(p?.p_slug === "atelier-cyp" ? PAGE : null));
  sb.repondreRpc("fidelite_publique", ok(null));
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
  sb.repondreTable("realisations", ok([]));
  vi.mocked(getOrCreateMyPro).mockResolvedValue(MON_PRO as never);
});

function ouvrir(options: { state?: unknown; precedentes?: string[] } = {}) {
  return rendre(<PagePublique />, {
    route: { pathname: "/pros/atelier-cyp", state: options.state },
    precedentes: options.precedentes,
    chemin: "/pros/:slug",
  });
}

describe("Page publique : bouton retour", () => {
  it("depuis la marketplace, ramène à la liste des professionnels", async () => {
    ouvrir({ state: { depuis: "marketplace" } });
    const [retour] = await screen.findAllByRole("link", { name: "Retour à la liste des professionnels" });
    expect(retour).toHaveAttribute("href", "/");
  });

  it("ouverte directement (lien partagé), propose tous les professionnels", async () => {
    ouvrir();
    const [retour] = await screen.findAllByRole("link", { name: "Voir tous les professionnels" });
    expect(retour).toHaveAttribute("href", "/");
  });

  it("ouverte depuis une autre page de l'application, revient à cette page", async () => {
    const { utilisateur, adresse } = ouvrir({ precedentes: ["/messages/conv-1"] });
    const [retour] = await screen.findAllByRole("button", { name: "Revenir à la page précédente" });
    await utilisateur.click(retour);
    expect(adresse()).toBe("/messages/conv-1");
  });

  it("le pro qui ouvre sa page depuis son espace y retourne", async () => {
    connecter("pro");
    const { utilisateur, adresse } = ouvrir({ precedentes: ["/espace/fidelite"], state: { depuis: "espace" } });
    const [retour] = await screen.findAllByRole("button", { name: "Retour à mon espace" });
    await utilisateur.click(retour);
    expect(adresse()).toBe("/espace/fidelite");
  });

  it("le pro qui arrive sur sa page sans historique est renvoyé vers son agenda", async () => {
    connecter("pro");
    ouvrir();
    await waitFor(async () => {
      const [retour] = await screen.findAllByRole("link", { name: "Retour à mon espace" });
      expect(retour).toHaveAttribute("href", "/espace/agenda");
    });
  });

});

describe("Page publique : vue du propriétaire", () => {
  it("le pro voit le bandeau « Votre page publique » et aucun bouton pour s'écrire", async () => {
    connecter("pro");
    ouvrir();
    expect(await screen.findByText("Votre page publique")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Modifier/ })[0]).toHaveAttribute("href", "/espace/reglages");
    expect(screen.queryByRole("button", { name: /Écrire/ })).not.toBeInTheDocument();
  });

  it("sur la page d'un autre pro, ni bandeau ni restriction", async () => {
    connecter("pro");
    vi.mocked(getOrCreateMyPro).mockResolvedValue(AUTRE_PRO as never);
    ouvrir();
    await screen.findAllByText("Atelier Cyp");
    await waitFor(() => expect(getOrCreateMyPro).toHaveBeenCalled());
    expect(screen.queryByText("Votre page publique")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Écrire/ }).length).toBeGreaterThan(0);
  });

  it("un client ne déclenche jamais la création d'une fiche pro", async () => {
    connecter("client");
    ouvrir();
    await screen.findAllByText("Atelier Cyp");
    expect(screen.getAllByRole("button", { name: /Écrire/ }).length).toBeGreaterThan(0);
    expect(getOrCreateMyPro).not.toHaveBeenCalled();
  });

  it("une adresse inconnue affiche la page introuvable", async () => {
    rendre(<PagePublique />, { route: "/pros/inconnu", chemin: "/pros/:slug" });
    await waitFor(() => expect(sb.appelsRpc("page_publique")[0]?.params).toEqual({ p_slug: "inconnu" }));
    expect(await screen.findByText("Page introuvable")).toBeInTheDocument();
  });
});
