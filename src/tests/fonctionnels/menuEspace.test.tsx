import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EspaceNav } from "@/components/EspaceNav";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { ligneConversation } from "@/tests/outils/fabriques";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  connecter("pro");
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" } as never);
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreRpc("mes_conversations", ok([]));
});

const nav = () => screen.getByRole("navigation", { name: "Espace professionnel" });
const groupe = (titre: string) => within(nav()).getByRole("region", { name: titre });
const liens = (titre: string) => within(groupe(titre)).queryAllByRole("link").map((l) => l.textContent?.trim());

describe("Menu de l'espace pro : catégories", () => {
  it("range chaque section dans sa catégorie, la Marketplace à part", async () => {
    rendre(<EspaceNav />, { route: "/espace/agenda" });
    await waitFor(() => expect(liens("Votre vitrine")).toContain("Ma page publique"));
    expect(liens("Au quotidien")).toEqual(["Agenda", "Messages", "Clients", "Équipe"]);
    expect(liens("Votre offre")).toEqual(["Prestations", "Horaires et congés", "Fidélité"]);
    expect(liens("Votre vitrine")).toEqual(["Ma page publique", "Personnaliser ma page", "Portfolio", "Studio", "Widget de réservation"]);
    expect(liens("Votre compte")).toEqual(["Réglages", "Abonnement", "Aide et contact"]);
    expect(within(nav()).getByRole("link", { name: "Marketplace" })).toHaveAttribute("href", "/");
    // Chaque section n'apparaît qu'une fois (la visite de Gloss retrouve chaque lien sans ambiguïté).
    const tous = within(nav()).getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(new Set(tous).size).toBe(tous.length);
  });

  it("une catégorie se replie et le reste après rechargement", async () => {
    const { utilisateur, unmount } = rendre(<EspaceNav />, { route: "/espace/agenda" });
    const offre = within(nav()).getByRole("button", { name: "Votre offre" });
    expect(offre).toHaveAttribute("aria-expanded", "true");
    await utilisateur.click(offre);
    expect(offre).toHaveAttribute("aria-expanded", "false");
    expect(liens("Votre offre")).toEqual([]);
    expect(JSON.parse(localStorage.getItem("prestia-menu-espace-replis")!)).toEqual(["offre"]);
    unmount();

    rendre(<EspaceNav />, { route: "/espace/agenda" });
    expect(within(nav()).getByRole("button", { name: "Votre offre" })).toHaveAttribute("aria-expanded", "false");
    expect(within(nav()).getByRole("button", { name: "Au quotidien" })).toHaveAttribute("aria-expanded", "true");
  });

  it("la catégorie de la page ouverte se replie aussi", async () => {
    const { utilisateur } = rendre(<EspaceNav />, { route: "/espace/prestations" });
    const offre = within(nav()).getByRole("button", { name: "Votre offre" });
    expect(offre).toBeEnabled();
    await utilisateur.click(offre);
    expect(offre).toHaveAttribute("aria-expanded", "false");
    expect(liens("Votre offre")).toEqual([]);
  });

  it("repliée mais contenant la page ouverte : dépliée, avec la section marquée", () => {
    localStorage.setItem("prestia-menu-espace-replis", JSON.stringify(["offre", "compte"]));
    rendre(<EspaceNav />, { route: "/espace/horaires" });
    expect(within(nav()).getByRole("button", { name: "Votre offre" })).toHaveAttribute("aria-expanded", "true");
    expect(within(groupe("Votre offre")).getByRole("link", { name: "Horaires et congés" })).toHaveAttribute("aria-current", "page");
    expect(liens("Votre compte")).toEqual([]);
  });
});

describe("Menu de l'espace pro : téléphone", () => {
  it("le bouton Menu indique la page en cours, s'ouvre, et se referme en changeant de page", async () => {
    const { utilisateur, adresse } = rendre(<EspaceNav />, { route: "/espace/studio" });
    const bouton = within(nav()).getByRole("button", { name: /^Menu/ });
    expect(bouton).toHaveTextContent("Menu · Studio");
    expect(bouton).toHaveAttribute("aria-expanded", "false");
    await utilisateur.click(bouton);
    expect(bouton).toHaveAttribute("aria-expanded", "true");
    await utilisateur.click(within(nav()).getByRole("link", { name: "Prestations" }));
    expect(adresse()).toBe("/espace/prestations");
    expect(bouton).toHaveAttribute("aria-expanded", "false");
    expect(bouton).toHaveTextContent("Menu · Prestations");
  });

  it("menu fermé : les messages non lus restent visibles sur le bouton", async () => {
    sb.repondreRpc("mes_conversations", ok([ligneConversation({ id: "c1", non_lus: 2 })]));
    rendre(<EspaceNav />, { route: "/espace/agenda" });
    const bouton = within(nav()).getByRole("button", { name: /^Menu/ });
    await waitFor(() => expect(bouton).toHaveTextContent("2 messages non lus"));
  });
});
