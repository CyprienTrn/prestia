import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Compagnon } from "@/components/decouverte/Compagnon";
import { EspaceDecouverte } from "@/components/decouverte/Decouverte";
import { VISITES } from "@/lib/decouverte";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

/* ------------------------------------------------------------------ */
/* Un espace pro réduit : menu, cloche, titre, onglets de la carte.    */
/* ------------------------------------------------------------------ */

function PageEspace() {
  const { pathname } = useLocation();
  return (
    <div>
      <button type="button" aria-label="Notifications, 2 non lues">
        Cloche
      </button>
      <nav aria-label="Espace professionnel">
        <Link to="/espace/agenda">Agenda</Link>
        <Link to="/espace/prestations">Prestations</Link>
        <Link to="/espace/horaires">Horaires</Link>
        <Link to="/pros/cyp">Ma page publique</Link>
      </nav>
      <main>
        <h1>Page {pathname}</h1>
        {pathname === "/espace/prestations" && (
          <div role="tablist" aria-label="Gestion de la carte">
            <button role="tab" id="onglet-promotions" type="button">
              Promotions
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

const ESPACE = (
  <Routes>
    <Route element={<EspaceDecouverte />}>
      <Route path="/espace/*" element={<PageEspace />} />
    </Route>
    <Route path="*" element={null} />
  </Routes>
);

type Ligne = Record<string, unknown> | null;

function base(ligne: Ligne) {
  sb.repondreTable("decouverte", (r) => (r.action === "select" ? ok(ligne) : ok(null)));
}

const ecritures = () => sb.requetes("decouverte").filter((r) => r.action === "upsert");
const derniereEcriture = () => ecritures().at(-1)?.valeurs as Record<string, unknown>;

const dejaProposee = (modif: Record<string, unknown> = {}) => ({
  proposee_at: "2026-11-20T10:00:00Z",
  mode: null,
  etape: 0,
  terminee_at: null,
  astuces_vues: [],
  astuces_auto: true,
  ...modif,
});

beforeEach(() => {
  localStorage.clear();
  connecter("pro");
  // jsdom ne calcule pas la mise en page : les éléments sont considérés visibles.
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
});

afterEach(() => vi.restoreAllMocks());

/* ================================================================== */
/* Accueil                                                             */
/* ================================================================== */

describe("Accueil d'un nouveau pro", () => {
  it("présente Gloss et propose les deux visites", async () => {
    base(null);
    rendre(ESPACE, { route: "/espace/agenda" });
    const accueil = await screen.findByRole("dialog", { name: "Bonjour, je suis Gloss" });
    expect(within(accueil).getByRole("img", { name: "Gloss, votre compagnon" })).toBeInTheDocument();
    expect(within(accueil).getByRole("button", { name: /Visite complète.*20 étapes/ })).toBeInTheDocument();
    expect(within(accueil).getByRole("button", { name: /Visite express.*7 étapes/ })).toBeInTheDocument();
    expect(within(accueil).getByRole("button", { name: /Visite complète/ })).toHaveFocus();
  });

  it("n'affiche rien tant que la progression n'est pas chargée", () => {
    sb.repondreTable("decouverte", () => new Promise(() => {}) as never);
    rendre(ESPACE, { route: "/espace/agenda" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Gloss/ })).not.toBeInTheDocument();
  });

  it("peut être remis à plus tard, sans revenir ensuite", async () => {
    base(null);
    const { utilisateur } = rendre(ESPACE, { route: "/espace/agenda" });
    await utilisateur.click(await screen.findByRole("button", { name: "Plus tard" }));
    expect(screen.queryByRole("dialog", { name: "Bonjour, je suis Gloss" })).not.toBeInTheDocument();
    expect(derniereEcriture()).toMatchObject({ mode: null, terminee_at: null });
    expect(derniereEcriture().proposee_at).toEqual(expect.any(String));
    expect(screen.getByRole("button", { name: /^Gloss : astuces, visites guidées et aide/ })).toBeInTheDocument();
  });

  it("se ferme avec Échap comme « Plus tard »", async () => {
    base(null);
    rendre(ESPACE, { route: "/espace/agenda" });
    await screen.findByRole("dialog", { name: "Bonjour, je suis Gloss" });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Bonjour, je suis Gloss" })).not.toBeInTheDocument());
    expect(derniereEcriture().proposee_at).toEqual(expect.any(String));
  });

  it("ne s'affiche plus une fois proposé", async () => {
    base(dejaProposee({ astuces_auto: false }));
    rendre(ESPACE, { route: "/espace/agenda" });
    expect(await screen.findByRole("button", { name: /^Gloss : astuces/ })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

/* ================================================================== */
/* Visite guidée                                                       */
/* ================================================================== */

describe("Visite guidée", () => {
  it("déroule la visite express page par page", async () => {
    base(null);
    const { utilisateur, adresse } = rendre(ESPACE, { route: "/espace/agenda" });
    await utilisateur.click(await screen.findByRole("button", { name: /Visite express/ }));

    const etape1 = await screen.findByRole("dialog", { name: "Visite express : Bonjour, je suis Gloss" });
    expect(within(etape1).getByText("Étape 1 sur 7")).toBeInTheDocument();
    expect(within(etape1).queryByRole("button", { name: "Précédent" })).not.toBeInTheDocument();
    expect(derniereEcriture()).toMatchObject({ mode: "express", etape: 0 });

    await utilisateur.click(within(etape1).getByRole("button", { name: "C'est parti" }));
    const etape2 = await screen.findByRole("dialog", { name: /^Visite express : Votre carte/ });
    expect(within(etape2).getByText("Étape 2 sur 7")).toBeInTheDocument();
    await waitFor(() => expect(adresse()).toBe("/espace/prestations"));
    expect(derniereEcriture()).toMatchObject({ mode: "express", etape: 1 });
  });

  it("met en lumière l'élément expliqué", async () => {
    base(dejaProposee({ mode: "express", etape: 1 }));
    rendre(ESPACE, { route: "/espace/prestations" });
    await screen.findByRole("dialog", { name: /Votre carte/ });
    await waitFor(() => expect(document.querySelector("[data-projecteur]")).toBeInTheDocument(), { timeout: 2000 });
  });

  it("en changeant de page, garde la mise en lumière sur l'élément de la nouvelle page", async () => {
    // Étape 3 (agenda) reprise depuis une autre page : l'élément de l'ancienne page ne doit pas être retenu.
    base(dejaProposee({ mode: "complete", etape: 2 }));
    const { adresse } = rendre(ESPACE, { route: "/espace/horaires" });
    await waitFor(() => expect(adresse()).toBe("/espace/agenda"));
    await waitFor(() => expect(document.querySelector("[data-projecteur]")).toBeInTheDocument(), { timeout: 2500 });
    await act(() => new Promise((r) => setTimeout(r, 1500)));
    expect(document.querySelector("[data-projecteur]")).toBeInTheDocument();
  });

  it("reprend la visite là où le pro l'avait laissée", async () => {
    base(dejaProposee({ mode: "complete", etape: 2 }));
    const { adresse } = rendre(ESPACE, { route: "/espace/horaires" });
    const etape = await screen.findByRole("dialog", { name: /^Visite complète/ });
    expect(within(etape).getByText("Étape 3 sur 20")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Gloss : astuces/ })).not.toBeInTheDocument();
    await waitFor(() => expect(adresse()).toBe(VISITES.complete.etapes[2].route));
  });

  it("revient en arrière avec « Précédent »", async () => {
    base(dejaProposee({ mode: "complete", etape: 3 }));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/agenda" });
    await utilisateur.click(await screen.findByRole("button", { name: "Précédent" }));
    expect(await screen.findByText("Étape 3 sur 20")).toBeInTheDocument();
    expect(derniereEcriture()).toMatchObject({ etape: 2 });
  });

  it("se pilote au clavier", async () => {
    base(dejaProposee({ mode: "complete", etape: 1 }));
    rendre(ESPACE, { route: "/espace/agenda" });
    await screen.findByText("Étape 2 sur 20");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(await screen.findByText("Étape 3 sur 20")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(await screen.findByText("Étape 2 sur 20")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText(/sur 20/)).not.toBeInTheDocument());
    expect(derniereEcriture()).toMatchObject({ mode: null, etape: 0, terminee_at: null });
  });

  it("peut être quittée puis rejouée depuis Gloss", async () => {
    base(dejaProposee({ mode: "express", etape: 2 }));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/horaires" });
    await utilisateur.click(await screen.findByRole("button", { name: "Quitter la visite" }));
    expect(derniereEcriture()).toMatchObject({ mode: null });

    await utilisateur.click(screen.getByRole("button", { name: /^Gloss : astuces/ }));
    const menu = screen.getByRole("region", { name: "Gloss, votre compagnon" });
    await utilisateur.click(within(menu).getByRole("button", { name: /Visite complète/ }));
    expect(await screen.findByText("Étape 1 sur 20")).toBeInTheDocument();
    expect(derniereEcriture()).toMatchObject({ mode: "complete", etape: 0 });
  });

  it("se termine sur l'action proposée", async () => {
    const derniere = VISITES.express.etapes.length - 1;
    base(dejaProposee({ mode: "express", etape: derniere }));
    const { utilisateur, adresse } = rendre(ESPACE, { route: "/espace/agenda" });
    expect(await screen.findByText(`Étape ${derniere + 1} sur ${derniere + 1}`)).toBeInTheDocument();
    expect(document.querySelector('[data-humeur="content"]')).toBeInTheDocument();
    await utilisateur.click(screen.getByRole("button", { name: "Créer mes prestations" }));
    await waitFor(() => expect(adresse()).toBe("/espace/prestations"));
    expect(screen.queryByText(/Étape/)).not.toBeInTheDocument();
    expect(derniereEcriture()).toMatchObject({ mode: null });
    expect(derniereEcriture().terminee_at).toEqual(expect.any(String));
  });

  it("peut aussi se terminer sans suivre l'action", async () => {
    const derniere = VISITES.express.etapes.length - 1;
    base(dejaProposee({ mode: "express", etape: derniere }));
    const { utilisateur, adresse } = rendre(ESPACE, { route: "/espace/agenda" });
    await utilisateur.click(await screen.findByRole("button", { name: "Terminer" }));
    expect(adresse()).toBe("/espace/agenda");
    expect(derniereEcriture().terminee_at).toEqual(expect.any(String));
  });
});

/* ================================================================== */
/* Astuces                                                             */
/* ================================================================== */

describe("Bulles d'astuces", () => {
  it("présente d'elle-même une astuce en arrivant sur une page", async () => {
    base(dejaProposee());
    const { utilisateur } = rendre(ESPACE, { route: "/espace/prestations" });
    const bulle = await screen.findByRole("region", { name: "Astuce de Gloss" }, { timeout: 2500 });
    expect(within(bulle).getByText("La durée décide des créneaux")).toBeInTheDocument();
    expect(within(bulle).getByText(/1 sur 3/)).toBeInTheDocument();

    await utilisateur.click(within(bulle).getByRole("button", { name: "Astuce suivante" }));
    expect(derniereEcriture().astuces_vues).toEqual(["prestations-duree"]);
    expect(within(bulle).getByText("Masquer sans supprimer")).toBeInTheDocument();
  });

  it("ne repropose pas les astuces déjà lues", async () => {
    base(dejaProposee({ astuces_vues: ["prestations-duree", "prestations-masquer"] }));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/prestations" });
    const bulle = await screen.findByRole("region", { name: "Astuce de Gloss" }, { timeout: 2500 });
    expect(within(bulle).getByText("Lancer une promotion")).toBeInTheDocument();
    await utilisateur.click(within(bulle).getByRole("button", { name: "Compris" }));
    expect(screen.queryByRole("region", { name: "Astuce de Gloss" })).not.toBeInTheDocument();
    expect(derniereEcriture().astuces_vues).toEqual(["prestations-duree", "prestations-masquer", "prestations-promotions"]);
  });

  it("n'apparaît pas quand les bulles sont coupées", async () => {
    base(dejaProposee({ astuces_auto: false }));
    rendre(ESPACE, { route: "/espace/prestations" });
    const gloss = await screen.findByRole("button", { name: /^Gloss : astuces/ });
    expect(gloss).toHaveAccessibleName("Gloss : astuces, visites guidées et aide, 3 astuces non lues");
    await act(() => new Promise((r) => setTimeout(r, 1200)));
    expect(screen.queryByRole("region", { name: "Astuce de Gloss" })).not.toBeInTheDocument();
  });

  it("peut être coupée depuis la bulle", async () => {
    base(dejaProposee());
    const { utilisateur } = rendre(ESPACE, { route: "/espace/prestations" });
    const bulle = await screen.findByRole("region", { name: "Astuce de Gloss" }, { timeout: 2500 });
    await utilisateur.click(within(bulle).getByRole("button", { name: "Ne plus afficher" }));
    expect(derniereEcriture()).toMatchObject({ astuces_auto: false });
    expect(screen.queryByRole("region", { name: "Astuce de Gloss" })).not.toBeInTheDocument();
  });

  it("montre l'élément concerné par une astuce", async () => {
    base(dejaProposee({ astuces_auto: false }));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/prestations" });
    await utilisateur.click(await screen.findByRole("button", { name: /^Gloss : astuces/ }));
    const menu = screen.getByRole("region", { name: "Gloss, votre compagnon" });
    const promo = within(menu).getByText("Lancer une promotion").closest("li")!;
    await utilisateur.click(within(promo).getByRole("button", { name: "Me montrer" }));

    const dialogue = await screen.findByRole("dialog", { name: "Astuce : Lancer une promotion" });
    await waitFor(() => expect(document.querySelector("[data-projecteur]")).toBeInTheDocument(), { timeout: 2000 });
    expect(derniereEcriture().astuces_vues).toEqual(["prestations-promotions"]);
    await utilisateur.click(within(dialogue).getByRole("button", { name: "Compris" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("liste les astuces de la page et règle les bulles automatiques", async () => {
    base(dejaProposee({ astuces_auto: false, astuces_vues: ["agenda-telephone"] }));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/agenda" });
    const gloss = await screen.findByRole("button", { name: /^Gloss : astuces/ });
    await utilisateur.click(gloss);
    expect(gloss).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("region", { name: "Gloss, votre compagnon" });
    expect(within(menu).getByText("Un rendez-vous pris par téléphone")).toBeInTheDocument();
    expect(within(menu).getAllByText("(nouvelle)")).toHaveLength(1);

    await utilisateur.click(within(menu).getByRole("button", { name: "Marquer comme lue" }));
    expect(derniereEcriture().astuces_vues).toEqual(["agenda-telephone", "agenda-en-ligne"]);

    const case_ = within(menu).getByRole("checkbox", { name: /Me montrer une astuce/ });
    expect(case_).not.toBeChecked();
    await utilisateur.click(case_);
    expect(derniereEcriture()).toMatchObject({ astuces_auto: true });
  });

  it("se ferme avec Échap", async () => {
    base(dejaProposee({ astuces_auto: false }));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/agenda" });
    await utilisateur.click(await screen.findByRole("button", { name: /^Gloss : astuces/ }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Gloss, votre compagnon" })).not.toBeInTheDocument();
  });
});

/* ================================================================== */
/* Enregistrement                                                      */
/* ================================================================== */

describe("Enregistrement de la progression", () => {
  it("fonctionne sans la table, avec le navigateur", async () => {
    sb.repondreTable("decouverte", echec("relation \"decouverte\" does not exist", "42P01"));
    const { utilisateur } = rendre(ESPACE, { route: "/espace/agenda" });
    await utilisateur.click(await screen.findByRole("button", { name: "Plus tard" }));
    const local = JSON.parse(localStorage.getItem("prestia-decouverte:a97564a4-27b6-4466-bf98-1c3379656575")!);
    expect(local.proposeeLe).toEqual(expect.any(String));
  });

  it("ne fait rien sans compte connecté", async () => {
    const { deconnecter } = await import("@/tests/outils/authFactice");
    deconnecter();
    rendre(ESPACE, { route: "/espace/agenda" });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sb.requetes("decouverte")).toHaveLength(0);
  });
});

/* ================================================================== */
/* Gloss                                                               */
/* ================================================================== */

describe("Compagnon", () => {
  it.each(["salut", "explique", "montre", "content"] as const)("se dessine avec l'humeur « %s »", (humeur) => {
    const { container } = render(<Compagnon humeur={humeur} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-humeur", humeur);
    expect(screen.getByRole("img", { name: "Gloss, votre compagnon" })).toBeInTheDocument();
  });

  it("est caché aux lecteurs d'écran quand il est décoratif", () => {
    const { container } = render(<Compagnon decoratif />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("n'anime rien quand l'appareil demande moins de mouvements", () => {
    const { container } = render(<Compagnon />);
    expect(container.querySelector("style")!.textContent).toContain("prefers-reduced-motion: reduce");
  });
});
