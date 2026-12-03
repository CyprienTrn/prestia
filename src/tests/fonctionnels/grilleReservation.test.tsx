import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CadreGrille, GrilleCreneaux, type JourCreneaux } from "@/components/reservation/GrilleCreneaux";
import { ApparenceGrilleContexte } from "@/components/reservation/contexteGrille";
import { MESSAGE_CIBLE, MESSAGE_PRET } from "@/components/signature/ApercuCadre";
import { decalerJour } from "@/lib/exceptionsPlanningService";
import { GRILLE_DEFAUT, type GrilleSignature, type Variante } from "@/lib/grilleReservation";
import { configParDefaut, type ConfigSignature } from "@/lib/pageSignature";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { ApercuSignaturePage } from "@/pages/ApercuSignaturePage";
import { PersonnaliserPage } from "@/pages/espace/PersonnaliserPage";
import { PagePublique } from "@/pages/public/PagePublique";
import { connecter } from "@/tests/outils/authFactice";
import { donneesPagePublique } from "@/tests/outils/pagePubliqueFactice";
import { rendre } from "@/tests/outils/rendu";
import { ok, supabaseFactice as sb, type RequeteTable } from "@/tests/outils/supabaseFactice";

vi.mock("@/lib/supabaseService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseService")>()),
  getOrCreateMyPro: vi.fn(),
}));

const CONTEXTE = { nomAtelier: "Atelier Cyp", description: "Poses gel et nail art minimaliste.", teinte: "#7A2E4D" };

/* ------------------------------------------------------------------ */
/* Deux semaines de créneaux, à partir d'un lundi (fermé)              */
/* ------------------------------------------------------------------ */

const LUNDI = "2030-12-02";
const MATIN = [540, 570, 600, 630, 660, 690, 705];
const APRES_MIDI = [720, 780, 840, 900, 960, 1020];
const SOIR = [1080, 1110];
const JOURS: JourCreneaux[] = Array.from({ length: 14 }, (_, i) => {
  const iso = decalerJour(LUNDI, i);
  if (i % 7 === 0 || i % 7 === 6) return { iso, creneaux: [] }; // lundi et dimanche
  if (i === 2) return { iso, creneaux: [600, 900] }; // mercredi presque complet
  return { iso, creneaux: [...MATIN, ...APRES_MIDI, ...SOIR] };
});

function Grille({ variante, jours }: { variante: Variante; jours: JourCreneaux[] }) {
  const [iso, setIso] = useState<string | null>(null);
  return (
    <CadreGrille couleurAtelier="#7A2E4D" variante={variante} data-testid="cadre">
      <GrilleCreneaux slug="atelier-cyp" prestationId="pose" couleurAtelier="#7A2E4D" jours={jours} iso={iso} onJour={setIso} variante={variante} />
    </CadreGrille>
  );
}

function afficher(modif: Partial<GrilleSignature> | null, options: { variante?: Variante; couleur?: string | null; jours?: JourCreneaux[] } = {}) {
  const { variante = "panneau", couleur = null, jours = JOURS } = options;
  const ui = <Grille variante={variante} jours={jours} />;
  return rendre(
    modif ? <ApparenceGrilleContexte.Provider value={{ grille: { ...GRILLE_DEFAUT, ...modif }, couleur }}>{ui}</ApparenceGrilleContexte.Provider> : ui,
    { route: "/pros/atelier-cyp" },
  );
}

const racine = (container: HTMLElement) => container.querySelector("[data-grille]") as HTMLElement;
const creneaux = () => screen.getAllByRole("link", { name: /^Réserver / });
const jours = () => within(screen.getByRole("group", { name: "Choisir un jour" })).getAllByRole("button");

/* ================================================================== */
/* La grille                                                           */
/* ================================================================== */

describe("Grille d'origine (page simple)", () => {
  it("garde la présentation du panneau : semaine en grille, six créneaux par moment", () => {
    const { container } = afficher(null);
    expect(screen.getByRole("group", { name: "Choisir un jour" })).toHaveClass("grid-cols-7");
    expect(jours()).toHaveLength(14);
    expect(jours()[0]).toBeDisabled();
    expect(jours()[1]).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Matin")).toBeInTheDocument();
    expect(screen.getByText("Après-midi")).toBeInTheDocument();
    expect(screen.queryByText("Soirée")).not.toBeInTheDocument();
    expect(creneaux()).toHaveLength(12);
    expect(screen.getByRole("link", { name: "Voir tous les créneaux" })).toHaveAttribute("href", "/pros/atelier-cyp/reserver?prestation=pose");
    expect(container.querySelector("[data-grille-cadre]")).not.toHaveAttribute("data-grille-fond");
    expect(racine(container)).toHaveAttribute("data-forme", "contour");
    expect(racine(container)).toHaveAttribute("data-survol", "discret");
    expect(screen.queryByText("Au plus tôt")).not.toBeInTheDocument();
  });

  it("garde le bandeau défilant et huit créneaux par moment dans la section", () => {
    afficher(null, { variante: "section" });
    expect(screen.getByRole("group", { name: "Choisir un jour" })).toHaveClass("overflow-x-auto", "-mx-4");
    expect(creneaux()).toHaveLength(7 + 8);
  });

  it("chaque créneau mène au parcours de réservation, créneau choisi", () => {
    afficher(null);
    const premier = creneaux()[0];
    expect(premier).toHaveAccessibleName("Réserver mardi 3 décembre à 09:00");
    expect(premier.getAttribute("href")).toMatch(/^\/pros\/atelier-cyp\/reserver\?prestation=pose&creneau=2030-12-03T/);
  });

  it("change de jour", async () => {
    const { utilisateur } = afficher(null);
    await utilisateur.click(jours()[2]);
    expect(jours()[2]).toHaveAttribute("aria-pressed", "true");
    expect(creneaux()).toHaveLength(2);
    expect(screen.getByText("Mercredi 4 décembre")).toBeInTheDocument();
  });
});

describe("Grille réglée (formule Signature)", () => {
  it("affiche une seule semaine", () => {
    afficher({ nbJours: "7" });
    expect(jours()).toHaveLength(7);
  });

  it("annonce l'absence de créneau sur la période choisie", () => {
    const vides = JOURS.map((j, i) => (i < 7 ? { ...j, creneaux: [] } : j));
    afficher({ nbJours: "7" }, { jours: vides });
    expect(screen.getByText("Aucun créneau libre dans les sept prochains jours.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir les dates suivantes" })).toBeInTheDocument();
  });

  it("présente les jours en bandeau dans le panneau, ou en semaine dans la section", () => {
    const { unmount } = afficher({ jours: "bandeau" });
    expect(screen.getByRole("group", { name: "Choisir un jour" })).toHaveClass("overflow-x-auto");
    expect(screen.getByRole("group", { name: "Choisir un jour" })).not.toHaveClass("-mx-4");
    unmount();
    afficher({ jours: "semaine" }, { variante: "section" });
    expect(screen.getByRole("group", { name: "Choisir un jour" })).toHaveClass("grid-cols-7");
  });

  it("présente les jours libres en liste, avec leurs premiers créneaux", () => {
    afficher({ jours: "liste", dernieresPlaces: true });
    expect(screen.queryByRole("group", { name: "Choisir un jour" })).not.toBeInTheDocument();
    const liste = screen.getByRole("list", { name: "Jours disponibles" });
    const lignes = within(liste).getAllByRole("listitem").filter((li) => li.parentElement === liste);
    expect(lignes).toHaveLength(4);
    expect(within(lignes[0]).getAllByRole("link")).toHaveLength(3);
    expect(within(lignes[0]).getByText("15 créneaux")).toBeInTheDocument();
    expect(within(lignes[0]).getByText("et 12 autres ce jour-là")).toBeInTheDocument();
    expect(within(lignes[1]).getByText("Plus que 2 créneaux")).toBeInTheDocument();
  });

  it("range les créneaux en matin, après-midi et soirée, ou sans regroupement", () => {
    const { unmount } = afficher({ regroupement: "journee" });
    expect(screen.getByText("Soirée")).toBeInTheDocument();
    unmount();
    afficher({ regroupement: "continu", nombre: "tous" });
    expect(screen.queryByText("Matin")).not.toBeInTheDocument();
    expect(creneaux()).toHaveLength(15);
  });

  it("montre le nombre de créneaux choisi", () => {
    afficher({ nombre: "4" });
    expect(creneaux()).toHaveLength(8);
  });

  it("met en avant le créneau le plus proche", () => {
    const { container } = afficher({ plusTot: true });
    expect(screen.getByText("Au plus tôt")).toBeInTheDocument();
    const enAvant = container.querySelectorAll("[data-plus-tot]");
    expect(enAvant).toHaveLength(1);
    expect(enAvant[0]).toHaveAccessibleName("Réserver mardi 3 décembre à 09:00, le créneau le plus proche");
  });

  it("montre le remplissage de chaque jour", () => {
    const { container } = afficher({ remplissage: true });
    const niveaux = [...container.querySelectorAll("[data-niveau]")].map((e) => e.getAttribute("data-niveau"));
    expect(niveaux).toHaveLength(10);
    expect(niveaux[0]).toBe("3");
    expect(niveaux[1]).toBe("1");
  });

  it("signale une journée presque complète", async () => {
    const { utilisateur } = afficher({ dernieresPlaces: true });
    expect(screen.queryByText(/Plus que/)).not.toBeInTheDocument();
    await utilisateur.click(jours()[2]);
    expect(screen.getByText("Plus que 2 créneaux")).toBeInTheDocument();
  });

  it("affiche le petit mot sous la grille", () => {
    afficher({ message: "Un empêchement ? Prévenez-moi 48 h avant." });
    expect(screen.getByText("Un empêchement ? Prévenez-moi 48 h avant.")).toBeInTheDocument();
  });

  it("porte la forme, le survol et l'apparition choisis", () => {
    const { container } = afficher({ forme: "pilule", survol: "lueur", apparition: "cascade" });
    expect(racine(container)).toHaveAttribute("data-forme", "pilule");
    expect(racine(container)).toHaveAttribute("data-survol", "lueur");
    expect(racine(container)).toHaveAttribute("data-apparition", "cascade");
    expect(container.querySelector("style")?.textContent).toContain("prefers-reduced-motion: reduce");
  });

  it("prend la couleur choisie, avec un texte lisible sur le jour sélectionné", () => {
    const { container } = afficher({ couleur: "perso" }, { couleur: "#F2C14E" });
    expect(jours()[1]).toHaveStyle({ backgroundColor: "#F2C14E", color: "#2A1A24" });
    expect((container.querySelector("[data-grille-cadre]") as HTMLElement).style.getPropertyValue("--g-couleur")).toBe("#F2C14E");
  });

  it("pose un bloc sombre autour de la section, sans faire déborder le bandeau", () => {
    const { container } = afficher({ fond: "sombre" }, { variante: "section" });
    const cadre = container.querySelector("[data-grille-cadre]")!;
    expect(cadre).toHaveAttribute("data-grille-fond", "sombre");
    expect(cadre).toHaveClass("rounded-lg", "p-4");
    expect(screen.getByRole("group", { name: "Choisir un jour" })).not.toHaveClass("-mx-4");
  });

  it("garde le fond transparent sans bloc", () => {
    const { container } = afficher({ fond: "transparent" }, { variante: "section" });
    const cadre = container.querySelector("[data-grille-cadre]")!;
    expect(cadre).toHaveAttribute("data-grille-fond", "transparent");
    expect(cadre).not.toHaveClass("p-4");
  });
});

/* ================================================================== */
/* Sur la page publique                                                */
/* ================================================================== */

describe("Page publique Signature", () => {
  beforeEach(() => {
    vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
    sb.repondreRpc("fidelite_publique", ok(null));
    sb.repondreRpc("mes_notifications", ok([]));
    sb.repondreTable("realisations", ok([]));
  });

  function ouvrir(publiee: ConfigSignature | null) {
    sb.repondreRpc("page_publique", ok(donneesPagePublique()));
    sb.repondreRpc("page_signature_publique", ok(publiee));
    return rendre(<PagePublique />, { route: "/pros/atelier-cyp", chemin: "/pros/:slug" });
  }

  const avecGrille = (modif: Partial<GrilleSignature>, sections?: (c: ConfigSignature) => ConfigSignature["sections"]) => {
    const c = configParDefaut(CONTEXTE);
    return { ...c, grille: { ...c.grille, ...modif }, sections: sections ? sections(c) : c.sections };
  };

  const panneau = () => screen.queryByRole("complementary", { name: "Votre réservation" });
  const blocDispo = (container: HTMLElement) => container.querySelector('[data-section="disponibilites"]')!;

  it("la page simple garde sa grille et ses textes", async () => {
    ouvrir(null);
    const aside = await screen.findByRole("complementary", { name: "Votre réservation" });
    expect(within(aside).getByText("Prochaines disponibilités")).toBeInTheDocument();
    expect(within(aside).getByRole("link", { name: "Choisir un créneau" })).toBeInTheDocument();
  });

  it("place le panneau à gauche, sans qu'il suive le défilement", async () => {
    const { container } = ouvrir(avecGrille({ cote: "gauche", fixe: false }));
    await waitFor(() => expect(container.querySelector("[data-signature]")).not.toBeNull());
    const aside = await screen.findByRole("complementary", { name: "Votre réservation" });
    expect(aside).toHaveClass("lg:order-first");
    expect(aside.parentElement).toHaveClass("lg:grid-cols-[380px_minmax(0,1fr)]");
    expect(aside.querySelector(".sticky")).toBeNull();
  });

  it("met la grille en section pleine largeur sur ordinateur", async () => {
    const { container } = ouvrir(avecGrille({ emplacement: "section" }));
    await waitFor(() => expect(container.querySelector("[data-signature]")).not.toBeNull());
    await waitFor(() => expect(blocDispo(container)).toBeTruthy());
    expect(blocDispo(container)).not.toHaveClass("lg:hidden");
    expect(panneau()).not.toBeInTheDocument();
  });

  it("revient au panneau si la section Disponibilités est masquée", async () => {
    const { container } = ouvrir(
      avecGrille({ emplacement: "section" }, (c) => c.sections.map((s) => (s.type === "disponibilites" ? { ...s, visible: false } : s))),
    );
    await waitFor(() => expect(container.querySelector("[data-signature]")).not.toBeNull());
    expect(await screen.findByRole("complementary", { name: "Votre réservation" })).toBeInTheDocument();
  });

  it("suit les textes et le contenu choisis pour le panneau", async () => {
    ouvrir(avecGrille({ titre: "Mes prochains créneaux", bouton: "Je réserve", recap: false, ecrire: false, annulation: false }));
    const aside = await screen.findByRole("complementary", { name: "Votre réservation" });
    await waitFor(() => expect(within(aside).getByText("Mes prochains créneaux")).toBeInTheDocument());
    expect(within(aside).queryByText("Votre réservation")).not.toBeInTheDocument();
    expect(within(aside).getByRole("link", { name: "Je réserve" })).toBeInTheDocument();
    expect(within(aside).queryByText(/annulation/i)).not.toBeInTheDocument();
    expect(within(aside).queryByRole("button", { name: /écrire/i })).not.toBeInTheDocument();
    // Le bouton de la barre du téléphone prend le même texte.
    expect(screen.getAllByRole("link", { name: "Je réserve" }).length).toBeGreaterThanOrEqual(2);
  });

  it("prend la couleur d'accent de l'ambiance", async () => {
    const c = avecGrille({ couleur: "accent" });
    const { container } = ouvrir({ ...c, style: { ...c.style, accent: "#B08D57" } });
    await waitFor(() => expect(container.querySelector("[data-grille-cadre]")).not.toBeNull());
    const cadre = container.querySelector("[data-grille-cadre]") as HTMLElement;
    expect(cadre.style.getPropertyValue("--g-couleur")).toBe("#B08D57");
  });
});

/* ================================================================== */
/* Dans l'éditeur                                                      */
/* ================================================================== */

describe("Éditeur : onglet Réservation", () => {
  let ligne: { brouillon: ConfigSignature; publie: ConfigSignature | null; publie_at: string | null } | null;

  beforeEach(() => {
    connecter("pro");
    ligne = null;
    vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp", teinte: "#7A2E4D" } as never);
    sb.repondreRpc("ma_formule", ok({ formule: "signature", jusqua: null }));
    sb.repondreRpc("page_publique", ok(donneesPagePublique()));
    sb.repondreTable("pages_signature", (r: RequeteTable) => {
      if (r.action === "upsert") {
        ligne = { publie: null, publie_at: null, ...ligne, brouillon: (r.valeurs as { brouillon: ConfigSignature }).brouillon };
        return ok(null);
      }
      return ok(ligne);
    });
  });

  async function ouvrirOnglet() {
    const vue = rendre(<PersonnaliserPage />, { route: "/espace/personnaliser" });
    await screen.findByRole("heading", { name: "Personnaliser ma page" });
    await vue.utilisateur.click(screen.getByRole("tab", { name: "Réservation" }));
    return vue;
  }

  const enregistre = (verifier: (b: ConfigSignature) => void) =>
    waitFor(() => {
      expect(ligne).not.toBeNull();
      verifier(ligne!.brouillon);
    }, { timeout: 2500 });

  it("propose les modèles et applique celui choisi", async () => {
    const { utilisateur } = await ouvrirOnglet();
    const modeles = screen.getByRole("radiogroup", { name: "Modèles de grille" });
    expect(within(modeles).getAllByRole("radio")).toHaveLength(5);
    expect(within(modeles).getByRole("radio", { name: /Classique/ })).toHaveAttribute("aria-checked", "true");
    await utilisateur.click(within(modeles).getByRole("radio", { name: /Nuit/ }));
    expect(within(modeles).getByRole("radio", { name: /Nuit/ })).toHaveAttribute("aria-checked", "true");
    await enregistre((b) => expect(b.grille).toMatchObject({ fond: "sombre", survol: "lueur", plusTot: true }));
  });

  it("montre un aperçu de la grille réglée", async () => {
    const { utilisateur } = await ouvrirOnglet();
    const apercu = screen.getByRole("region", { name: "Aperçu de la grille" });
    expect(within(apercu).getByRole("group", { name: "Choisir un jour" })).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("radio", { name: /Agenda/ }));
    expect(within(apercu).getByRole("list", { name: "Jours disponibles" })).toBeInTheDocument();
  });

  it("règle l'emplacement : le côté du panneau disparaît en section", async () => {
    const { utilisateur } = await ouvrirOnglet();
    await utilisateur.click(screen.getByRole("radio", { name: "À gauche" }));
    await utilisateur.click(screen.getByRole("switch", { name: "Le panneau suit le défilement" }));
    await enregistre((b) => expect(b.grille).toMatchObject({ cote: "gauche", fixe: false }));
    await utilisateur.click(screen.getByRole("radio", { name: "Section" }));
    expect(screen.queryByRole("radiogroup", { name: "Côté du panneau" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Titre du panneau/)).not.toBeInTheDocument();
    await enregistre((b) => expect(b.grille.emplacement).toBe("section"));
  });

  it("propose d'afficher la section Disponibilités masquée", async () => {
    const c = configParDefaut(CONTEXTE);
    ligne = {
      brouillon: { ...c, grille: { ...c.grille, emplacement: "section" }, sections: c.sections.map((s) => (s.type === "disponibilites" ? { ...s, visible: false } : s)) },
      publie: null,
      publie_at: null,
    };
    const { utilisateur } = await ouvrirOnglet();
    expect(screen.getByText(/La section Disponibilités est masquée/)).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Afficher la section" }));
    expect(screen.queryByText(/La section Disponibilités est masquée/)).not.toBeInTheDocument();
    await enregistre((b) => expect(b.sections.find((s) => s.type === "disponibilites")?.visible).toBe(true));
  });

  it("adapte les réglages à la présentation en liste", async () => {
    const { utilisateur } = await ouvrirOnglet();
    expect(screen.getByRole("radiogroup", { name: "Regroupement" })).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("radio", { name: "Liste" }));
    expect(screen.queryByRole("radiogroup", { name: "Regroupement" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Montrer le remplissage de chaque jour" })).not.toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Créneaux montrés par jour" })).toBeInTheDocument();
  });

  it("règle une couleur sur mesure et les effets", async () => {
    const { utilisateur } = await ouvrirOnglet();
    expect(screen.queryByLabelText("Code de la couleur de la grille")).not.toBeInTheDocument();
    await utilisateur.click(screen.getByRole("radio", { name: "Sur mesure" }));
    const code = screen.getByLabelText("Code de la couleur de la grille");
    await utilisateur.clear(code);
    await utilisateur.type(code, "47735C");
    await utilisateur.click(screen.getByRole("radio", { name: "Remplissage" }));
    await utilisateur.click(screen.getByRole("radio", { name: "En cascade" }));
    await utilisateur.click(screen.getByRole("switch", { name: "Mettre en avant le créneau le plus proche" }));
    await enregistre((b) =>
      expect(b.grille).toMatchObject({ couleur: "perso", couleurPerso: "#47735C", survol: "remplissage", apparition: "cascade", plusTot: true }),
    );
  });

  it("enregistre les textes de la grille", async () => {
    const { utilisateur } = await ouvrirOnglet();
    expect(screen.getByLabelText(/Titre du panneau/)).toHaveAttribute("placeholder", "Prochaines disponibilités");
    await utilisateur.type(screen.getByLabelText(/Titre du panneau/), "Mes créneaux");
    await utilisateur.type(screen.getByLabelText(/Texte du bouton de réservation/), "Je réserve");
    await utilisateur.type(screen.getByLabelText(/Petit mot sous la grille/), "À bientôt");
    await enregistre((b) => expect(b.grille).toMatchObject({ titre: "Mes créneaux", bouton: "Je réserve", message: "À bientôt" }));
  });

  it("demande à l'aperçu de descendre jusqu'à la grille", async () => {
    const vue = rendre(<PersonnaliserPage />, { route: "/espace/personnaliser" });
    await screen.findByRole("heading", { name: "Personnaliser ma page" });
    const cadre = screen.getByTitle("Aperçu de votre page sur ordinateur") as HTMLIFrameElement;
    const envoyer = vi.spyOn(cadre.contentWindow!, "postMessage");
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: MESSAGE_PRET }, origin: window.location.origin, source: cadre.contentWindow }));
    });
    await waitFor(() => expect(envoyer).toHaveBeenCalled());
    expect(envoyer.mock.calls.some(([m]) => (m as { type: string }).type === MESSAGE_CIBLE)).toBe(false);

    await vue.utilisateur.click(screen.getByRole("tab", { name: "Réservation" }));
    await waitFor(() => expect(envoyer).toHaveBeenCalledWith({ type: MESSAGE_CIBLE, cible: "grille" }, window.location.origin));
  });
});

/* ================================================================== */
/* Page d'aperçu                                                       */
/* ================================================================== */

describe("Page d'aperçu", () => {
  const defilement = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getOrCreateMyPro).mockResolvedValue({ id: "pro-1", nom: "Atelier Cyp", slug: "atelier-cyp" } as never);
    sb.repondreRpc("page_publique", ok(donneesPagePublique()));
    sb.repondreRpc("fidelite_publique", ok(null));
    sb.repondreRpc("mes_notifications", ok([]));
    sb.repondreRpc("mes_conversations", ok([]));
    sb.repondreTable("realisations", ok([]));
    sb.repondreTable("profiles", ok({ id: "x", full_name: "Cyp", avatar_path: null, role: "pro", landing_page: null }));
    sb.repondreTable("pages_signature", ok({ brouillon: configParDefaut(CONTEXTE), publie: null, publie_at: null }));
    Element.prototype.scrollIntoView = defilement;
    vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    defilement.mockReset();
  });

  it("descend jusqu'à la grille quand l'éditeur le demande", async () => {
    connecter("pro");
    const { container } = rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    await waitFor(() => expect(container.querySelector("[data-grille-cadre]")).not.toBeNull());
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, data: { type: MESSAGE_CIBLE, cible: "grille" } }));
    });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(defilement).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
  });

  it("ignore une demande venue d'une autre origine", async () => {
    connecter("pro");
    const { container } = rendre(<ApercuSignaturePage />, { route: "/apercu-signature" });
    await waitFor(() => expect(container.querySelector("[data-grille-cadre]")).not.toBeNull());
    act(() => {
      fireEvent(window, new MessageEvent("message", { origin: "https://pirate.example", data: { type: MESSAGE_CIBLE, cible: "grille" } }));
    });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(defilement).not.toHaveBeenCalled();
  });
});
