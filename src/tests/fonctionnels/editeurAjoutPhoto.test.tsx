import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonnaliserPage } from "@/pages/espace/PersonnaliserPage";
import type { ConfigSignature } from "@/lib/pageSignature";
import { ajouterRealisation, type Realisation } from "@/lib/portfolioService";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { connecter } from "@/tests/outils/authFactice";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));
vi.mock("@/lib/portfolioService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/portfolioService")>()),
  ajouterRealisation: vi.fn(),
}));

let ligne: { brouillon: ConfigSignature; publie: null; publie_at: null } | null;

const nouvelle = (id: string): Realisation => ({
  id,
  chemin: `pro-1/${id}.webp`,
  cheminVignette: `pro-1/${id}-vignette.webp`,
  url: `https://photos.test/${id}.webp`,
  urlVignette: `https://photos.test/${id}-vignette.webp`,
  largeur: 1200,
  hauteur: 1500,
  couleur: "#E8D5CF",
  legende: "",
  prestationId: null,
  clienteId: null,
  visible: true,
  aLaUne: false,
  ordreUne: 0,
  creeLe: "2026-12-02T10:00:00Z",
});

const PHOTO_EXISTANTE = {
  id: "photo-1",
  chemin: "p1.webp",
  chemin_vignette: "p1-v.webp",
  largeur: 1200,
  hauteur: 1500,
  couleur: "#F2E6E0",
  legende: "Création 1",
  a_la_une: true,
  cree_le: "2026-11-01T10:00:00Z",
};

beforeEach(() => {
  connecter("pro");
  ligne = null;
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" } as never);
  vi.mocked(ajouterRealisation).mockReset();
  sb.repondreRpc("ma_formule", ok({ formule: "signature", jusqua: null }));
  sb.repondreRpc("page_publique", ok(donneesPagePublique()));
  sb.repondreTable("pages_signature", (r: RequeteTable) => {
    if (r.action === "upsert") {
      ligne = { publie: null, publie_at: null, brouillon: (r.valeurs as { brouillon: ConfigSignature }).brouillon };
      return ok(null);
    }
    return ok(ligne);
  });
});

async function ouvrir() {
  const vue = rendre(<PersonnaliserPage />, { route: "/espace/personnaliser" });
  await screen.findByRole("heading", { name: "Personnaliser ma page" });
  return vue;
}

const fichier = () => new File(["image"], "pose.jpg", { type: "image/jpeg" });
const brouillon = () => ligne?.brouillon;

describe("Éditeur : ajouter une photo sans quitter la page", () => {
  it("en-tête sans photo : la photo envoyée rejoint le portfolio et devient celle de l'en-tête", async () => {
    vi.mocked(ajouterRealisation).mockResolvedValue(nouvelle("photo-neuve"));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    expect(screen.getByText("La photo rejoint aussi votre portfolio.")).toBeInTheDocument();

    await utilisateur.upload(screen.getAllByTestId("ajout-photo-fichier")[0], fichier());

    await waitFor(() => expect(brouillon()?.entete.photoId).toBe("photo-neuve"), { timeout: 2500 });
    expect(vi.mocked(ajouterRealisation)).toHaveBeenCalledWith("pro-1", expect.any(File), expect.objectContaining({ visible: true }));
    const choix = screen.getByRole("radiogroup", { name: "Photo de l'en-tête" });
    expect(within(choix).getByRole("radio", { name: "Photo 1" })).toHaveAttribute("aria-checked", "true");
  });

  it("avec des photos : la tuile « Ajouter une photo » se place après « Automatique »", async () => {
    sb.repondreRpc("page_publique", ok(donneesPagePublique({ realisations: [PHOTO_EXISTANTE] })));
    vi.mocked(ajouterRealisation).mockResolvedValue(nouvelle("photo-2"));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    const choix = screen.getByRole("radiogroup", { name: "Photo de l'en-tête" });
    const ajout = within(choix).getByRole("button", { name: "Ajouter une photo" });
    expect(within(choix).getByRole("radio", { name: "Automatique" }).nextElementSibling?.contains(ajout)).toBe(true);

    await utilisateur.upload(screen.getAllByTestId("ajout-photo-fichier")[0], fichier());
    await waitFor(() => expect(within(choix).getAllByRole("radio")).toHaveLength(3));
    await waitFor(() => expect(brouillon()?.entete.photoId).toBe("photo-2"), { timeout: 2500 });
    expect(within(choix).getByRole("radio", { name: "Création 1" })).toHaveAttribute("aria-checked", "false");
  });

  it("galerie : la photo ajoutée entre dans la sélection", async () => {
    sb.repondreRpc("page_publique", ok(donneesPagePublique({ realisations: [PHOTO_EXISTANTE] })));
    vi.mocked(ajouterRealisation).mockResolvedValue(nouvelle("photo-galerie"));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("button", { name: "Ajouter une section" }));
    await utilisateur.click(screen.getByRole("button", { name: /^Galerie/ }));
    await utilisateur.upload(screen.getAllByTestId("ajout-photo-fichier")[0], fichier());

    await waitFor(() => {
      const g = brouillon()?.sections.find((s) => s.type === "galerie");
      expect(g?.type === "galerie" && g.photos).toEqual(["photo-galerie"]);
    }, { timeout: 2500 });
    expect(screen.getByText("1 photo choisie, dans l'ordre de vos clics.")).toBeInTheDocument();
  });

  it("annonce un envoi qui échoue, sans rien changer", async () => {
    vi.mocked(ajouterRealisation).mockRejectedValue(new Error("L'envoi de la photo n'a pas abouti. Vérifiez votre connexion."));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(screen.getByRole("tab", { name: "En-tête" }));
    await utilisateur.upload(screen.getAllByTestId("ajout-photo-fichier")[0], fichier());
    expect(await screen.findByRole("alert")).toHaveTextContent("L'envoi de la photo n'a pas abouti");
    expect(screen.getByRole("button", { name: "Ajouter une photo" })).toBeEnabled();
  });
});
