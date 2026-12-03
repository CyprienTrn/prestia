import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PagePublique } from "@/pages/public/PagePublique";
import { configParDefaut, type ConfigSignature, type Section } from "@/lib/pageSignature";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "Poses gel et nail art minimaliste.", teinte: "#7A2E4D" };
const PHOTO = { id: "photo-1", chemin: "p1.webp", chemin_vignette: "p1-v.webp", largeur: 1200, hauteur: 1500, couleur: "#C99AA9", legende: "Babyboomer", prestation_id: null, a_la_une: true, cree_le: "2026-10-01T10:00:00Z" };

/** Configuration Signature publiée, à partir de la page simple. */
function signature(modif: (c: ConfigSignature) => ConfigSignature = (c) => c) {
  return modif(configParDefaut(CONTEXTE));
}

function ouvrir(publiee: ConfigSignature | null, options: { realisations?: unknown[] } = {}) {
  sb.repondreRpc("page_publique", ok(donneesPagePublique(options)));
  sb.repondreRpc("page_signature_publique", ok(publiee));
  return rendre(<PagePublique />, { route: "/pros/atelier-cyp", chemin: "/pros/:slug" });
}

const ordreAffiche = (container: HTMLElement) => [...container.querySelectorAll("[data-section]")].map((e) => e.getAttribute("data-section"));

beforeEach(() => {
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
  sb.repondreRpc("fidelite_publique", ok(null));
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreTable("realisations", ok([]));
});

describe("Page publique : mode simple ou Signature", () => {
  it("sans version Signature publiée, la page simple s'affiche comme avant", async () => {
    const { container } = ouvrir(null);
    expect(await screen.findAllByText("Atelier Cyp")).not.toHaveLength(0);
    expect(container.querySelector("[data-signature]")).toBeNull();
    expect(sb.appelsRpc("page_signature_publique")[0].params).toEqual({ p_pro_id: "pro-1" });
  });

  it("avec une version publiée, la page suit l'ordre choisi et cache les sections masquées", async () => {
    const config = signature((c) => {
      const sections = [...c.sections].reverse().map((s) => (s.type === "realisations" ? { ...s, visible: false } : s));
      return { ...c, sections };
    });
    const { container } = ouvrir(config);
    await waitFor(() => expect(container.querySelector("[data-signature]")).not.toBeNull());
    expect(ordreAffiche(container)).toEqual(["infos", "fidelite", "disponibilites", "prestations"]);
  });

  it("les sections existantes prennent les titres choisis", async () => {
    const config = signature((c) => ({
      ...c,
      sections: c.sections.map((s) => (s.type === "prestations" ? { ...s, titre: "Ma carte", sousTitre: "Tout est fait main." } : s)),
    }));
    ouvrir(config);
    expect(await screen.findByRole("heading", { name: "Ma carte" })).toBeInTheDocument();
    expect(screen.getByText("Tout est fait main.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Prestations" })).not.toBeInTheDocument();
  });

  it("affiche l'en-tête, l'accroche et le bandeau d'annonce choisis", async () => {
    const config = signature((c) => ({
      ...c,
      entete: { ...c.entete, disposition: "epuree", titre: "L'atelier de Cyp", accroche: "Des ongles qui durent.", bouton: "Je réserve" },
      annonce: { active: true, texte: "−10 % sur les poses en décembre", style: "sombre" },
    }));
    const { container } = ouvrir(config);
    expect(await screen.findByRole("heading", { level: 1, name: "L'atelier de Cyp" })).toBeInTheDocument();
    expect(screen.getByText("Des ongles qui durent.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Je réserve" })).toHaveAttribute("href", "#prestations");
    expect(screen.getByRole("note", { name: "Annonce" })).toHaveTextContent("−10 % sur les poses en décembre");
    expect(container.querySelector('[data-entete="epuree"]')).not.toBeNull();
  });

  it("l'en-tête « grande photo » sans photo passe en épuré", async () => {
    const { container } = ouvrir(signature((c) => ({ ...c, entete: { ...c.entete, disposition: "couverture" } })));
    await waitFor(() => expect(container.querySelector("[data-entete]")).not.toBeNull());
    expect(container.querySelector('[data-entete="epuree"]')).not.toBeNull();
  });

  it("l'en-tête « grande photo » utilise la photo à la une", async () => {
    const { container } = ouvrir(signature((c) => ({ ...c, entete: { ...c.entete, disposition: "couverture" } })), { realisations: [PHOTO] });
    await waitFor(() => expect(container.querySelector('[data-entete="couverture"]')).not.toBeNull());
    expect(container.querySelector('[data-entete="couverture"] img')?.getAttribute("src")).toContain("p1.webp");
  });

  it("affiche les sections libres : texte, questions, engagements, liens", async () => {
    const libres: Section[] = [
      { id: "t1", type: "texte", visible: true, titre: "Mon histoire", sousTitre: "", fond: "auto", texte: "Dix ans de passion.", style: "encadre" },
      {
        id: "f1",
        type: "faq",
        visible: true,
        titre: "",
        sousTitre: "",
        fond: "auto",
        questions: [
          { question: "Combien de temps tient une pose ?", reponse: "Trois à quatre semaines." },
          { question: "Question sans réponse", reponse: "" },
        ],
      },
      { id: "e1", type: "engagements", visible: true, titre: "", sousTitre: "", fond: "auto", points: [{ icone: "goutte", titre: "Hygiène irréprochable", texte: "" }] },
      {
        id: "l1",
        type: "liens",
        visible: true,
        titre: "",
        sousTitre: "",
        fond: "auto",
        liens: [
          { libelle: "Instagram", url: "instagram.com/atelier.cyp" },
          { libelle: "Piège", url: "javascript:alert(1)" },
        ],
      },
    ];
    ouvrir(signature((c) => ({ ...c, sections: [...c.sections, ...libres] })));

    expect(await screen.findByRole("heading", { name: "Mon histoire" })).toBeInTheDocument();
    expect(screen.getByText("Dix ans de passion.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Questions fréquentes" })).toBeInTheDocument();
    expect(screen.getByText("Combien de temps tient une pose ?")).toBeInTheDocument();
    expect(screen.queryByText("Question sans réponse")).not.toBeInTheDocument();
    expect(screen.getByText("Hygiène irréprochable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/atelier.cyp");
    expect(screen.getByRole("link", { name: "Instagram" })).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.queryByRole("link", { name: "Piège" })).not.toBeInTheDocument();
  });

  it("un texte saisi n'est jamais interprété comme du HTML", async () => {
    const piege: Section = { id: "t1", type: "texte", visible: true, titre: "Titre", sousTitre: "", fond: "auto", texte: "<img src=x onerror=alert(1)>", style: "normal" };
    const { container } = ouvrir(signature((c) => ({ ...c, sections: [...c.sections, piege] })));
    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it("l'ambiance s'applique : couleur des boutons, fond, police chargée", async () => {
    const config = signature((c) => ({ ...c, style: { ...c.style, teinte: "#47735C", fond: "sauge", police: "playfair" } }));
    const { container } = ouvrir(config);
    await waitFor(() => expect(container.querySelector("[data-signature]")).not.toBeNull());
    const racine = container.querySelector<HTMLElement>("[data-signature]")!;
    expect(racine.style.getPropertyValue("--teinte")).toBe("#47735C");
    expect(racine.style.backgroundColor).toBe("rgb(241, 244, 239)");
    expect(document.querySelector('link[data-police*="Playfair"]')).not.toBeNull();
    // Les sections existantes reçoivent aussi la couleur de l'ambiance.
    const choix = within(screen.getByRole("group", { name: "Prestation souhaitée" })).getByRole("radio");
    expect(choix).toHaveStyle({ accentColor: "#47735C" });
  });

  it("une version publiée abîmée est relue sans erreur", async () => {
    const { container } = ouvrir({ style: { teinte: "pas une couleur" }, sections: "rien" } as never);
    await waitFor(() => expect(container.querySelector("[data-signature]")).not.toBeNull());
    // Valeurs par défaut : l'ordre de la page simple (sans réalisations, il n'y a pas de photo).
    expect(ordreAffiche(container)).toEqual(["prestations", "disponibilites", "fidelite", "infos"]);
    expect(screen.getAllByText("Atelier Cyp").length).toBeGreaterThan(0);
  });
});
