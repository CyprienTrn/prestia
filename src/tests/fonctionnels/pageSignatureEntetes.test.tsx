import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PagePublique } from "@/pages/public/PagePublique";
import { configParDefaut, nouvelleSection, type ConfigSignature, type DispositionEntete, type Section } from "@/lib/pageSignature";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "Poses gel et nail art minimaliste.", teinte: "#7A2E4D" };
const photo = (n: number, aLaUne = false) => ({
  id: `photo-${n}`,
  chemin: `p${n}.webp`,
  chemin_vignette: `p${n}-v.webp`,
  largeur: 1200,
  hauteur: 1500,
  couleur: "#C99AA9",
  legende: `Création ${n}`,
  prestation_id: null,
  a_la_une: aLaUne,
  cree_le: `2026-10-0${n}T10:00:00Z`,
});
const QUATRE = [photo(1, true), photo(2), photo(3), photo(4)];

const avec = (modif: (c: ConfigSignature) => ConfigSignature) => modif(configParDefaut(CONTEXTE));
const enTete = (modif: Partial<ConfigSignature["entete"]>) => avec((c) => ({ ...c, entete: { ...c.entete, ...modif } }));
const ajout = (section: Section) => avec((c) => ({ ...c, sections: [...c.sections, section] }));

function ouvrir(publiee: ConfigSignature, realisations: unknown[] = QUATRE) {
  sb.repondreRpc("page_publique", ok(donneesPagePublique({ realisations })));
  sb.repondreRpc("page_signature_publique", ok(publiee));
  const vue = rendre(<PagePublique />, { route: "/pros/atelier-cyp", chemin: "/pros/:slug" });
  return { ...vue, racine: () => vue.container.querySelector<HTMLElement>("[data-signature]") };
}

async function entete(publiee: ConfigSignature, realisations?: unknown[]) {
  const { container } = ouvrir(publiee, realisations);
  await waitFor(() => expect(container.querySelector("[data-entete]")).not.toBeNull());
  return container.querySelector<HTMLElement>("[data-entete]")!;
}

beforeEach(() => {
  vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
  sb.repondreRpc("fidelite_publique", ok(null));
  sb.repondreRpc("mes_notifications", ok([]));
  sb.repondreTable("realisations", ok([]));
});

describe("Neuf en-têtes", () => {
  it.each<DispositionEntete>(["vitrine", "couverture", "scindee", "carte", "mosaique", "centree", "magazine", "portrait", "epuree"])(
    "« %s » s'affiche avec le titre de l'atelier",
    async (disposition) => {
      const el = await entete(enTete({ disposition }));
      expect(el.dataset.entete).toBe(disposition);
      expect(within(el).getByRole("heading", { level: 1, name: "Atelier Cyp" })).toBeInTheDocument();
      expect(within(el).getByRole("link", { name: "Réserver" })).toHaveAttribute("href", "#prestations");
    },
  );

  it.each<DispositionEntete>(["couverture", "scindee", "carte", "magazine"])("« %s » sans photo passe en épuré", async (disposition) => {
    const el = await entete(enTete({ disposition }), []);
    expect(el.dataset.entete).toBe("epuree");
  });

  it("la mosaïque montre quatre photos, et passe en vitrine avec une seule", async () => {
    const el = await entete(enTete({ disposition: "mosaique" }));
    expect(within(el).getAllByRole("button", { name: /^Agrandir/ })).toHaveLength(4);
    const seule = await entete(enTete({ disposition: "mosaique" }), [photo(1, true)]);
    expect(seule.dataset.entete).toBe("vitrine");
  });

  it("la photo choisie remplace la photo à la une", async () => {
    const el = await entete(enTete({ disposition: "scindee", photoId: "photo-3" }));
    expect(within(el).getByRole("button", { name: "Agrandir : Création 3" })).toBeInTheDocument();
  });

  it("côté de la photo, alignement centré et forme en arche", async () => {
    const el = await entete(enTete({ disposition: "vitrine", cotePhoto: "gauche", alignement: "centre", formePhoto: "arche" }));
    const photoBouton = within(el).getByRole("button", { name: /^Agrandir/ });
    expect(photoBouton.className).toContain("lg:order-1");
    expect(photoBouton.style.borderRadius).toContain("999px");
    expect(within(el).getByRole("heading", { level: 1 }).parentElement?.className).toContain("text-center");
  });

  it("taille du titre et voile de la grande photo", async () => {
    const el = await entete(enTete({ disposition: "couverture", tailleTitre: "xl", voile: "fort", hauteur: "ecran" }));
    expect(within(el).getByRole("heading", { level: 1 }).className).toContain("lg:text-[108px]");
    expect(el.querySelector(".from-black\\/80")).not.toBeNull();
    expect(el.querySelector(".min-h-\\[85svh\\]")).not.toBeNull();
  });

  it("le second bouton mène à la section choisie, et disparaît si elle est masquée", async () => {
    const config = enTete({ boutonSecondaire: { actif: true, texte: "Voir mes créations", cible: "realisations" } });
    const el = await entete(config);
    expect(within(el).getByRole("link", { name: "Voir mes créations" })).toHaveAttribute("href", "#realisations");

    const masquee = { ...config, sections: config.sections.map((s) => (s.type === "infos" ? { ...s, visible: false } : s)) };
    const el2 = await entete({ ...masquee, entete: { ...masquee.entete, boutonSecondaire: { actif: true, texte: "Infos", cible: "infos" } } });
    expect(within(el2).queryByRole("link", { name: "Infos" })).not.toBeInTheDocument();
  });
});

describe("Style de la page", () => {
  it("largeur, accent, police du texte, forme des boutons et ombres", async () => {
    const { racine } = ouvrir(
      avec((c) => ({ ...c, style: { ...c.style, largeur: "large", accent: "#B08D57", policeTexte: "lora", formeBoutons: "carre", ombres: "aucune" } })),
    );
    await waitFor(() => expect(racine()).not.toBeNull());
    const style = racine()!.style;
    expect(style.getPropertyValue("--sig-largeur")).toBe("1360px");
    expect(style.getPropertyValue("--accent")).toBe("#B08D57");
    expect(style.getPropertyValue("--sig-police-texte")).toContain("Lora");
    expect(style.getPropertyValue("--sig-rayon-bouton")).toBe("2px");
    expect(racine()!.dataset.ombres).toBe("aucune");
    expect(document.querySelector('link[data-police*="Lora"]')).not.toBeNull();
  });

  it("style des titres de section, y compris ceux des sections existantes", async () => {
    const { racine } = ouvrir(avec((c) => ({ ...c, style: { ...c.style, styleTitres: "numerote", titresEnCouleur: true } })));
    await waitFor(() => expect(racine()).not.toBeNull());
    expect(racine()!.dataset.titres).toBe("numerote");
    expect(racine()!.hasAttribute("data-titres-couleur")).toBe(true);
    const titrePrestations = await screen.findByRole("heading", { level: 2, name: "Prestations" });
    expect(titrePrestations).toHaveClass("sig-titre");
  });

  it("séparateurs entre les sections, pas avant la première", async () => {
    const { container, racine } = ouvrir(avec((c) => ({ ...c, style: { ...c.style, separateurs: "ornement" } })));
    await waitFor(() => expect(racine()).not.toBeNull());
    const sections = container.querySelectorAll("[data-section]");
    expect(container.querySelectorAll('[data-separateur="ornement"]')).toHaveLength(sections.length - 1);
    expect(sections[0].querySelector("[data-separateur]")).toBeNull();
  });

  it("chaque section peut avoir son propre fond", async () => {
    const { container, racine } = ouvrir(
      avec((c) => ({ ...c, sections: c.sections.map((s) => (s.type === "infos" ? { ...s, fond: "blanc" } : s.type === "prestations" ? { ...s, fond: "teinte" } : s)) })),
    );
    await waitFor(() => expect(racine()).not.toBeNull());
    expect((container.querySelector('[data-section="infos"]') as HTMLElement).style.backgroundColor).toBe("rgb(255, 255, 255)");
    expect((container.querySelector('[data-section="prestations"]') as HTMLElement).style.backgroundImage).toContain("var(--voile)");
  });
});

describe("Nouvelles sections", () => {
  it("galerie : les photos choisies, dans l'ordre choisi", async () => {
    const galerie = { ...nouvelleSection("galerie"), titre: "Mes créations", photos: ["photo-4", "photo-2", "inconnue"] } as Section;
    ouvrir(ajout(galerie));
    const section = (await screen.findByRole("heading", { name: "Mes créations" })).closest("section")!;
    expect(within(section).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Agrandir : Création 4", "Agrandir : Création 2"]);
  });

  it("galerie sans sélection : les photos à la une d'abord ; sans photo : rien", async () => {
    const galerie = { ...nouvelleSection("galerie"), titre: "Mes créations", disposition: "grille" } as Section;
    ouvrir(ajout(galerie));
    const section = (await screen.findByRole("heading", { name: "Mes créations" })).closest("section")!;
    expect(within(section).getAllByRole("button")[0]).toHaveAccessibleName("Agrandir : Création 1");
    expect(within(section).getAllByRole("button")).toHaveLength(4);
  });

  it("chiffres clés : seuls les chiffres remplis s'affichent", async () => {
    const chiffres = {
      ...nouvelleSection("chiffres"),
      points: [
        { valeur: "8 ans", libelle: "d'expérience" },
        { valeur: "", libelle: "oublié" },
        { valeur: "+1 200", libelle: "poses" },
      ],
    } as Section;
    ouvrir(ajout(chiffres));
    const section = (await screen.findByRole("heading", { name: "En quelques chiffres" })).closest("section")!;
    expect(within(section).getAllByRole("listitem")).toHaveLength(2);
    expect(within(section).getByText("8 ans")).toBeInTheDocument();
    expect(within(section).queryByText("oublié")).not.toBeInTheDocument();
  });

  it("appel à réserver : texte et bouton vers les prestations", async () => {
    const appel = { ...nouvelleSection("appel"), titre: "Un set pour les fêtes ?", texte: "Créneaux de décembre ouverts.", bouton: "Je prends rendez-vous" } as Section;
    ouvrir(ajout(appel));
    const section = (await screen.findByRole("heading", { name: "Un set pour les fêtes ?" })).closest("section")!;
    expect(within(section).getByText("Créneaux de décembre ouverts.")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "Je prends rendez-vous" })).toHaveAttribute("href", "#prestations");
  });
});
