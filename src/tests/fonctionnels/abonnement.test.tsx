import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AbonnementPage } from "@/pages/espace/AbonnementPage";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

let formule: "essentiel" | "signature";
let jusqua: string | null;
let commande: Record<string, unknown> | null;
let offres: unknown[] | null;

const prixDuMoment = (f: string, p: string, base: number, prix = base, offre: Record<string, unknown> | null = null) => ({
  formule: f,
  periode: p,
  prix_base_centimes: base,
  prix_centimes: prix,
  offre,
});

beforeEach(() => {
  connecter("pro");
  formule = "essentiel";
  jusqua = null;
  commande = null;
  offres = null;
  sb.repondreRpc("ma_formule", () => ok({ formule, jusqua, demande: null, commande, deja_paye: false }));
  sb.repondreRpc("offres_abonnement_publiques", () => (offres ? ok(offres) : echec("Could not find the function", "PGRST202")));
});

async function ouvrir() {
  const vue = rendre(<AbonnementPage />, { route: "/espace/abonnement" });
  await screen.findByRole("heading", { level: 1, name: "Abonnement" });
  return vue;
}

const tete = (nom: "Essentiel" | "Signature") => within(screen.getByRole("article", { name: `Formule ${nom}` }));
const etat = () => within(screen.getByRole("region", { name: "Votre abonnement" }));
const periode = (libelle: RegExp) => within(screen.getByRole("radiogroup", { name: "Facturation" })).getByRole("radio", { name: libelle });
const espaces = (t: string | null | undefined) => (t ?? "").replace(/\s/g, " ");

describe("Abonnement : où en est le pro", () => {
  it("résume la formule, l'échéance et la suite", async () => {
    await ouvrir();
    expect(etat().getByText("Essentiel")).toBeInTheDocument();
    expect(etat().getByText("Sans échéance")).toBeInTheDocument();
    expect(etat().getByText(/Signature rend votre page publique unique/)).toBeInTheDocument();
  });

  it("en Signature : échéance, lien vers l'éditeur, et prolongation", async () => {
    formule = "signature";
    jusqua = "2027-01-31";
    await ouvrir();
    expect(etat().getByText("Jusqu'au 31 janv. 2027")).toBeInTheDocument();
    expect(etat().getByRole("link", { name: "Personnaliser ma page" })).toHaveAttribute("href", "/espace/personnaliser");
    expect(tete("Signature").getByText("Votre formule")).toBeInTheDocument();
    expect(tete("Signature").getByRole("link", { name: "Prolonger Signature" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=signature&periode=mensuel");
    expect(tete("Essentiel").getByRole("link", { name: "Choisir Essentiel" })).toBeInTheDocument();
  });

  it("rappelle une commande en attente, avec sa facturation", async () => {
    commande = {
      id: "c1",
      formule: "signature",
      periode: "annuel",
      prix_centimes: 29000,
      remise_centimes: 14500,
      total_centimes: 14500,
      statut: "en_attente",
      created_at: "2026-11-22T10:00:00Z",
    };
    await ouvrir();
    expect(periode(/Annuel/)).toHaveAttribute("aria-checked", "true");
    expect(espaces(etat().getByText(/en attente de paiement/).textContent)).toContain("Signature, à l'année, 145 € : en attente de paiement depuis le 22 nov. 2026.");
    expect(etat().getByRole("link", { name: "Voir ou modifier ma commande" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=signature&periode=annuel");
    expect(tete("Signature").getByRole("link", { name: "Reprendre ma commande" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=signature&periode=annuel");
  });

  it("annonce une base non migrée", async () => {
    sb.repondreRpc("ma_formule", echec("Could not find the function public.ma_formule", "PGRST202"));
    rendre(<AbonnementPage />, { route: "/espace/abonnement" });
    expect(await screen.findByText("Votre abonnement n'a pas pu être chargé")).toBeInTheDocument();
  });
});

describe("Abonnement : formules et prix", () => {
  it("présente les deux formules au mois, sans offre ni migration des offres", async () => {
    await ouvrir();
    expect(espaces(tete("Essentiel").getByText(/^19/).textContent)).toBe("19 €");
    expect(espaces(tete("Signature").getByText(/^29/).textContent)).toBe("29 €");
    expect(tete("Essentiel").getByText("Votre formule")).toBeInTheDocument();
    expect(tete("Signature").getByText("Recommandée")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Offres du moment" })).not.toBeInTheDocument();
    expect(document.querySelector("[data-prix-offre]")).toBeNull();
  });

  it("à l'année : prix annuel et équivalent mensuel ; les liens suivent la facturation", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(periode(/Annuel/));
    expect(espaces(tete("Signature").getByText(/^290/).textContent)).toBe("290 €");
    expect(espaces(tete("Signature").getByText(/^Soit/).textContent)).toBe("Soit 24,17 € par mois.");
    expect(tete("Signature").getByRole("link", { name: "Passer à Signature" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=signature&periode=annuel");
    expect(tete("Essentiel").getByRole("link", { name: "Souscrire à Essentiel" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=essentiel&periode=annuel");
  });

  it("un seul tableau dit ce que contient chaque formule, par thème", async () => {
    await ouvrir();
    const tableau = screen.getByRole("table", { name: "Ce que contient chaque formule" });
    expect(within(tableau).getByRole("columnheader", { name: "Gérer votre activité" })).toBeInTheDocument();
    expect(within(tableau).getByRole("columnheader", { name: "Votre page publique" })).toBeInTheDocument();
    const bandeau = within(tableau).getByRole("row", { name: /Bandeau d'annonce/ });
    expect(within(bandeau).getByText("Non inclus")).toBeInTheDocument();
    expect(within(bandeau).getByText("Inclus")).toBeInTheDocument();
    expect(within(tableau).getByRole("row", { name: /Page publique sur la marketplace/ })).toHaveTextContent("Mode simplePersonnalisée");
    expect(within(tableau).getByRole("row", { name: /Confirmations et rappels par e-mail/ })).toHaveTextContent("InclusInclus");
    expect(screen.getByText("Comment se passe le paiement ?")).toBeInTheDocument();
  });
});

describe("Abonnement : offres du moment", () => {
  beforeEach(() => {
    offres = [
      prixDuMoment("essentiel", "annuel", 19000),
      prixDuMoment("essentiel", "mensuel", 1900),
      prixDuMoment("signature", "annuel", 29000),
      prixDuMoment("signature", "mensuel", 2900, 1900, { libelle: "Offre de lancement", fin: "2099-12-31T22:59:00Z", cycles: 3, cumulable_code: true }),
    ];
  });

  it("le prix habituel est barré, à côté du prix payé", async () => {
    await ouvrir();
    const prix = await tete("Signature").findByText((_, el) => el?.hasAttribute("data-prix-offre") ?? false);
    expect(espaces(prix.textContent)).toBe("19 €au lieu de 29 €par mois");
    expect(within(prix).getByText(/29/).closest("s")).not.toBeNull();
    expect(tete("Signature").getByText("Offre de lancement")).toBeInTheDocument();
    expect(espaces(tete("Signature").getByText(/les 3 premiers mois/).textContent)).toContain("les 3 premiers mois, jusqu'au 31 déc. 2099.");
    expect(tete("Essentiel").queryByText(/au lieu de/)).not.toBeInTheDocument();
  });

  it("une bannière présente l'offre et mène au paiement", async () => {
    await ouvrir();
    const bandeau = within(await screen.findByRole("region", { name: "Offres du moment" }));
    expect(espaces(bandeau.getByText(/au lieu de/).textContent)).toBe("Signature à 19 € au lieu de 29 € par mois, les 3 premiers mois.");
    expect(bandeau.getByText("Jusqu'au 31 déc. 2099")).toBeInTheDocument();
    expect(bandeau.getByRole("link", { name: "En profiter" })).toHaveAttribute("href", "/espace/abonnement/paiement?formule=signature&periode=mensuel");
  });

  it("annonce les derniers jours", async () => {
    offres = [prixDuMoment("signature", "mensuel", 2900, 1900, { libelle: "Dernière chance", fin: new Date(Date.now() + 3.5 * 86_400_000).toISOString(), cycles: 1, cumulable_code: true })];
    await ouvrir();
    const bandeau = within(await screen.findByRole("region", { name: "Offres du moment" }));
    expect(bandeau.getByText(/plus que 3 jours/)).toBeInTheDocument();
  });

  it("l'offre annuelle n'apparaît qu'à l'année", async () => {
    offres = [prixDuMoment("signature", "annuel", 29000, 19900, { libelle: "Année découverte", fin: "2099-12-31T22:59:00Z", cycles: 1, cumulable_code: true })];
    const { utilisateur } = await ouvrir();
    await screen.findByRole("region", { name: "Offres du moment" });
    expect(tete("Signature").queryByText("Année découverte")).not.toBeInTheDocument();
    await utilisateur.click(periode(/Annuel/));
    expect(tete("Signature").getByText("Année découverte")).toBeInTheDocument();
    expect(espaces(tete("Signature").getByText(/^199/).textContent)).toBe("199 €");
  });
});
