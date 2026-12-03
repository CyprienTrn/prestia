import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MESSAGE_CONFIG, MESSAGE_PRET } from "@/components/signature/ApercuCadre";
import { ApercuSignaturePage } from "@/pages/ApercuSignaturePage";
import { configParDefaut } from "@/lib/pageSignature";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "", teinte: "#7A2E4D" };

beforeEach(() => {
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
  sb.repondreRpc("page_publique", ok(donneesPagePublique()));
  sb.repondreRpc("fidelite_publique", ok(null));
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
  sb.repondreTable("realisations", ok([]));
  sb.repondreTable("profiles", ok({ id: "x", full_name: "Cyp", avatar_path: null, role: "pro", landing_page: null }));
  const brouillon = configParDefaut(CONTEXTE);
  sb.repondreTable("pages_signature", ok({ brouillon: { ...brouillon, entete: { ...brouillon.entete, titre: "Titre du brouillon" } }, publie: null, publie_at: null }));
});

describe("Page d'aperçu (dans le cadre de l'éditeur)", () => {
  it("affiche le brouillon, puis chaque configuration reçue de l'éditeur", async () => {
    connecter("pro");
    const annonces = vi.spyOn(window.parent, "postMessage");
    rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    expect(await screen.findByRole("heading", { level: 1, name: "Titre du brouillon" })).toBeInTheDocument();
    expect(annonces).toHaveBeenCalledWith({ type: MESSAGE_PRET }, window.location.origin);

    const nouvelle = configParDefaut(CONTEXTE);
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: window.location.origin,
          data: { type: MESSAGE_CONFIG, config: { ...nouvelle, entete: { ...nouvelle.entete, titre: "Titre en direct" } } },
        }),
      );
    });
    expect(await screen.findByRole("heading", { level: 1, name: "Titre en direct" })).toBeInTheDocument();
  });

  it("recharge les données quand l'éditeur cite une photo ajoutée entre-temps", async () => {
    connecter("pro");
    rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    await screen.findByRole("heading", { level: 1, name: "Titre du brouillon" });
    const avant = sb.appelsRpc("page_publique").length;
    const config = configParDefaut(CONTEXTE);
    const envoyer = (photoId: string | null) =>
      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", { origin: window.location.origin, data: { type: MESSAGE_CONFIG, config: { ...config, entete: { ...config.entete, photoId } } } }),
        );
      });
    envoyer(null);
    expect(sb.appelsRpc("page_publique")).toHaveLength(avant);
    envoyer("photo-neuve");
    await waitFor(() => expect(sb.appelsRpc("page_publique").length).toBeGreaterThan(avant));
  });

  it("ignore une configuration venue d'une autre origine", async () => {
    connecter("pro");
    rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    await screen.findByRole("heading", { level: 1, name: "Titre du brouillon" });
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: "https://pirate.example",
          data: { type: MESSAGE_CONFIG, config: { entete: { titre: "Piraté" } } },
        }),
      );
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole("heading", { level: 1, name: "Piraté" })).not.toBeInTheDocument();
  });

  it("les liens ne quittent pas l'aperçu, les ancres internes fonctionnent", async () => {
    connecter("pro");
    const { utilisateur, adresse } = rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    await screen.findByRole("heading", { level: 1, name: "Titre du brouillon" });
    const versAccueil = screen.getAllByRole("link").find((a) => a.getAttribute("href") === "/");
    expect(versAccueil).toBeDefined();
    await utilisateur.click(versAccueil!);
    expect(adresse()).toBe("/apercu-signature");
    // Le bouton de l'en-tête descend vers les prestations (ancre interne, autorisée).
    expect(screen.getAllByRole("link", { name: "Réserver" }).some((a) => a.getAttribute("href") === "#prestations")).toBe(true);
  });

  it("est réservée aux comptes pro", async () => {
    connecter("client");
    sb.repondreTable("profiles", ok({ id: "x", full_name: "Léa", avatar_path: null, role: "client", landing_page: null }));
    rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    expect(await screen.findByText("L'aperçu est réservé aux comptes professionnels.")).toBeInTheDocument();
    await waitFor(() => expect(getOrCreateMyPro).not.toHaveBeenCalled());
  });
});
