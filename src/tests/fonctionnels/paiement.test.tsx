import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { navigation } from "@/lib/paiementService";
import { PaiementPage } from "@/pages/espace/PaiementPage";
import { connecter } from "@/tests/outils/authFactice";
import { rendre } from "@/tests/outils/rendu";
import { echec, echecFonction, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const TARIFS: Record<string, number> = { "essentiel:mensuel": 1900, "essentiel:annuel": 19000, "signature:mensuel": 2900, "signature:annuel": 29000 };
const CODES: Record<string, { valide: boolean; motif?: string; libelle?: string; type?: string; valeur?: number; cycles?: number }> = {
  LANCEMENT: { valide: true, libelle: "Offre de lancement", type: "pourcentage", valeur: 50, cycles: 3 },
  CADEAU: { valide: true, libelle: "Offert", type: "pourcentage", valeur: 100, cycles: 1 },
  NOEL: { valide: false, motif: "expire" },
};

let formuleActuelle: Record<string, unknown>;
let aller: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  connecter("pro");
  aller = vi.spyOn(navigation, "aller").mockImplementation(() => {});
  sb.repondreFonction("paiement-stripe", ok({ url: "https://checkout.stripe.com/c/pay/cs_test_1" }));
  formuleActuelle = { formule: "essentiel", jusqua: null, demande: null, commande: null, deja_paye: false };
  sb.repondreRpc("ma_formule", () => ok(formuleActuelle));
  sb.repondreRpc("apercu_commande", (p?: Record<string, unknown>) => {
    const prix = TARIFS[`${p!.p_formule}:${p!.p_periode}`];
    const c = p!.p_code ? CODES[String(p!.p_code)] : null;
    const remise = c?.valide ? Math.round((prix * (c.valeur ?? 0)) / 100) : 0;
    return ok({
      prix_centimes: prix,
      remise_centimes: remise,
      total_centimes: prix - remise,
      code: p!.p_code ? (c ? { ...c, code: p!.p_code, fin: "2027-01-31", remise_centimes: remise } : { valide: false, code: p!.p_code, motif: "inconnu" }) : null,
    });
  });
  sb.repondreRpc("creer_commande", (p?: Record<string, unknown>) => {
    const prix = TARIFS[`${p!.p_formule}:${p!.p_periode}`];
    const c = p!.p_code ? CODES[String(p!.p_code)] : null;
    const remise = c?.valide ? Math.round((prix * (c.valeur ?? 0)) / 100) : 0;
    return ok({
      id: "cmd-1",
      formule: p!.p_formule,
      periode: p!.p_periode,
      prix_centimes: prix,
      remise_centimes: remise,
      total_centimes: prix - remise,
      cycles_remise: c?.cycles ?? 0,
      code_promo: p!.p_code ?? null,
      statut: "en_attente",
      fournisseur: "stripe",
      created_at: "2026-11-23T10:00:00Z",
      jusqua: null,
    });
  });
  sb.repondreRpc("annuler_commande", ok(null));
});

async function ouvrir(recherche = "?formule=signature&periode=mensuel") {
  const vue = rendre(<PaiementPage />, { route: `/espace/abonnement/paiement${recherche}`, chemin: "/espace/abonnement/paiement" });
  await screen.findByRole("heading", { level: 1, name: "Votre abonnement" });
  return vue;
}

const recap = () => within(screen.getByRole("complementary", { name: "Récapitulatif" }));
const choix = (groupe: string, nom: RegExp) => within(screen.getByRole("radiogroup", { name: groupe })).getByRole("radio", { name: nom });
const total = () => recap().getByText((_, el) => el?.getAttribute("aria-live") === "polite");
const espaces = (t: string | null | undefined) => (t ?? "").replace(/\s/g, " ");

describe("Page de paiement : choix", () => {
  it("reprend la formule et la facturation de l'adresse", async () => {
    await ouvrir("?formule=signature&periode=annuel");
    expect(choix("Formule", /Signature/)).toHaveAttribute("aria-checked", "true");
    expect(choix("Facturation", /Annuelle/)).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(espaces(total().textContent)).toBe("290 €"));
    expect(recap().getByText("Facturation annuelle")).toBeInTheDocument();
    expect(espaces(recap().getByText(/^Puis/).textContent)).toBe("Puis 290 € par an, renouvelé chaque année.");
  });

  it("changer de formule ou de facturation met à jour le montant et l'adresse", async () => {
    const { utilisateur, adresse } = await ouvrir();
    await waitFor(() => expect(espaces(total().textContent)).toBe("29 €"));
    await utilisateur.click(choix("Formule", /Essentiel/));
    await waitFor(() => expect(espaces(total().textContent)).toBe("19 €"));
    await utilisateur.click(choix("Facturation", /Annuelle/));
    await waitFor(() => expect(espaces(total().textContent)).toBe("190 €"));
    expect(adresse()).toBe("/espace/abonnement/paiement?formule=essentiel&periode=annuel");
    expect(sb.appelsRpc("apercu_commande").at(-1)!.params).toEqual({ p_formule: "essentiel", p_periode: "annuel", p_code: null });
  });

  it("formule déjà réglée : rien aujourd'hui, premier prélèvement à la fin de la période payée", async () => {
    formuleActuelle = { ...formuleActuelle, formule: "signature", jusqua: "2099-01-31T00:00:00Z" };
    await ouvrir();
    expect(screen.getByText("Votre formule Signature est déjà réglée jusqu'au 31 janv. 2099 : le premier prélèvement aura lieu à cette date.")).toBeInTheDocument();
    await waitFor(() => expect(espaces(total().textContent)).toBe("0 €"));
    expect(espaces(recap().getByText(/^Premier prélèvement/).textContent)).toContain("Premier prélèvement de 29 € le 31 janv. 2099.");
    expect(screen.getByText("Rien à régler aujourd'hui")).toBeInTheDocument();
    expect(recap().getByRole("button", { name: "Continuer · 0 € aujourd'hui" })).toBeInTheDocument();
  });
});

describe("Page de paiement : code promo", () => {
  it("un code valable applique la remise, calculée par la base", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(recap().getByRole("button", { name: "J'ai un code promo" }));
    await utilisateur.type(recap().getByLabelText("Code promo"), "lancement");
    expect(recap().getByLabelText("Code promo")).toHaveValue("LANCEMENT");
    await utilisateur.click(recap().getByRole("button", { name: "Appliquer" }));

    expect(await recap().findByText("−50 % sur les 3 premiers mois")).toBeInTheDocument();
    expect(recap().getByText("LANCEMENT")).toBeInTheDocument();
    expect(espaces(recap().getByText(/^−14/).textContent)).toBe("−14,50 €");
    await waitFor(() => expect(espaces(total().textContent)).toBe("14,50 €"));
    expect(espaces(recap().getByText(/^Puis/).textContent)).toBe("Puis 14,50 € par mois pendant 2 mois, et 29 € ensuite.");
    expect(sb.appelsRpc("apercu_commande").at(-1)!.params).toMatchObject({ p_code: "LANCEMENT" });

    await utilisateur.click(recap().getByRole("button", { name: "Retirer" }));
    await waitFor(() => expect(espaces(total().textContent)).toBe("29 €"));
  });

  it("un code refusé est expliqué, et le prix reste plein", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(recap().getByRole("button", { name: "J'ai un code promo" }));
    await utilisateur.type(recap().getByLabelText("Code promo"), "NOEL{Enter}");
    expect(await recap().findByText("Ce code a expiré.")).toHaveAttribute("role", "alert");
    expect(recap().getByLabelText("Code promo")).toHaveAttribute("aria-invalid", "true");
    expect(espaces(total().textContent)).toBe("29 €");
    // Entrée applique le code sans valider la commande.
    expect(sb.appelsRpc("creer_commande")).toHaveLength(0);
  });

  it("trop d'essais : le message de la base s'affiche", async () => {
    const { utilisateur } = await ouvrir();
    sb.repondreRpc("apercu_commande", (p?: Record<string, unknown>) => (p?.p_code ? echec("trop_essais", "P0001") : ok({ prix_centimes: 2900, remise_centimes: 0, total_centimes: 2900, code: null })));
    await utilisateur.click(recap().getByRole("button", { name: "J'ai un code promo" }));
    await utilisateur.type(recap().getByLabelText("Code promo"), "ESSAI");
    await utilisateur.click(recap().getByRole("button", { name: "Appliquer" }));
    expect(await recap().findByText("Trop d'essais de codes. Réessayez dans une heure.")).toBeInTheDocument();
  });
});

describe("Page de paiement : validation", () => {
  it("il faut accepter le renouvellement avant de valider", async () => {
    const { utilisateur } = await ouvrir();
    const bouton = await recap().findByRole("button", { name: /Payer 29/ });
    expect(bouton).toBeDisabled();
    await utilisateur.click(recap().getByRole("checkbox", { name: /se renouvelle chaque mois/ }));
    expect(bouton).toBeEnabled();
  });

  it("enregistre la commande (code et nom pour la facture compris), puis ouvre la page de paiement Stripe", async () => {
    const { utilisateur } = await ouvrir("?formule=signature&periode=annuel");
    await utilisateur.click(recap().getByRole("button", { name: "J'ai un code promo" }));
    await utilisateur.type(recap().getByLabelText("Code promo"), "LANCEMENT{Enter}");
    await recap().findByText("−50 % sur les 3 premières années");
    await utilisateur.type(screen.getByLabelText(/Nom pour la facture/), "Atelier Cyp");
    await utilisateur.click(recap().getByRole("checkbox"));
    await utilisateur.click(recap().getByRole("button", { name: /Payer 145/ }));

    await waitFor(() => expect(aller).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_1"));
    expect(sb.appelsRpc("creer_commande")[0].params).toEqual({ p_formule: "signature", p_periode: "annuel", p_code: "LANCEMENT", p_nom_facture: "Atelier Cyp" });
    expect(sb.appelsFonction("paiement-stripe")[0].corps).toEqual({ action: "payer", commande_id: "cmd-1", origine: window.location.origin });
    expect(recap().getByRole("button", { name: "Ouverture du paiement…" })).toBeDisabled();
  });

  it("paiement en ligne pas encore ouvert : la commande est enregistrée, et peut être annulée", async () => {
    sb.repondreFonction("paiement-stripe", echecFonction(404, null));
    const { utilisateur } = await ouvrir("?formule=signature&periode=annuel");
    await utilisateur.click(await recap().findByRole("checkbox"));
    await utilisateur.click(recap().getByRole("button", { name: /Payer 290/ }));

    expect(await screen.findByRole("heading", { name: "Commande enregistrée" })).toBeInTheDocument();
    expect(screen.getByText(/pas encore ouvert : nous vous envoyons un lien de paiement sécurisé par e-mail/)).toBeInTheDocument();
    expect(aller).not.toHaveBeenCalled();
    await utilisateur.click(screen.getByRole("button", { name: "Annuler la commande" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Votre abonnement" })).toBeInTheDocument();
    expect(sb.appelsRpc("annuler_commande")[0].params).toEqual({ p_commande: "cmd-1" });
  });

  it("une commande offerte passe aussi par Stripe, qui enregistre la carte pour la suite", async () => {
    const { utilisateur } = await ouvrir();
    await utilisateur.click(recap().getByRole("button", { name: "J'ai un code promo" }));
    await utilisateur.type(recap().getByLabelText("Code promo"), "CADEAU{Enter}");
    await waitFor(() => expect(espaces(total().textContent)).toBe("0 €"));
    expect(screen.getByText("Rien à régler aujourd'hui")).toBeInTheDocument();
    expect(screen.getByText("Votre carte est enregistrée par Stripe pour les prélèvements suivants.")).toBeInTheDocument();
    await utilisateur.click(recap().getByRole("checkbox"));
    await utilisateur.click(recap().getByRole("button", { name: "Continuer · 0 € aujourd'hui" }));
    await waitFor(() => expect(aller).toHaveBeenCalledTimes(1));
  });

  it("un refus de Stripe est expliqué, et la page reste utilisable", async () => {
    sb.repondreFonction("paiement-stripe", echecFonction(502, { erreur: "stripe" }));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(await recap().findByRole("checkbox"));
    await utilisateur.click(recap().getByRole("button", { name: /Payer 29/ }));
    expect(await recap().findByText("Le service de paiement n'a pas répondu. Réessayez dans un instant.")).toBeInTheDocument();
    expect(recap().getByRole("button", { name: /Payer 29/ })).toBeEnabled();
  });

  it("explique un refus de la base", async () => {
    sb.repondreRpc("creer_commande", echec("code_epuise", "P0001"));
    const { utilisateur } = await ouvrir();
    await utilisateur.click(await recap().findByRole("checkbox"));
    await utilisateur.click(recap().getByRole("button", { name: /Payer/ }));
    expect(await recap().findByText("Ce code a déjà été utilisé autant de fois que prévu.")).toBeInTheDocument();
    expect(sb.appelsFonction()).toHaveLength(0);
  });
});

describe("Page de paiement : avec un abonnement en cours", () => {
  const abonnement = (formule: string, periode: string, arret = false) =>
    sb.repondreRpc("mon_abonnement_stripe", ok({ actif: true, gerable: true, formule, periode, statut: "active", arret_prevu: arret, echeance: "2026-12-23T10:00:00Z", prochain_montant: 2900, paiement_en_echec: false }));

  it("même formule, même facturation : rien à payer, gestion proposée", async () => {
    abonnement("signature", "mensuel");
    formuleActuelle = { ...formuleActuelle, formule: "signature", jusqua: "2026-12-23T10:00:00Z" };
    await ouvrir();
    expect(await screen.findByText("Votre abonnement Signature au mois est déjà en cours.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gérer mon abonnement" })).toBeInTheDocument();
    await cocherAccord();
    expect(recap().getByRole("button", { name: /Continuer|Payer/ })).toBeDisabled();
  });

  it("changement de formule : l'ancien abonnement s'arrête, le temps restant est déduit", async () => {
    abonnement("essentiel", "mensuel");
    await ouvrir();
    expect(await screen.findByText(/Votre abonnement Essentiel au mois s'arrête au paiement/)).toBeInTheDocument();
  });

  it("retour d'un paiement interrompu", async () => {
    await ouvrir("?formule=signature&periode=mensuel&interrompu=1");
    expect(screen.getByText(/Paiement interrompu\./).closest("[role=status]")).toHaveTextContent("Rien n'a été prélevé.");
  });
});

async function cocherAccord() {
  const { default: userEvent } = await import("@testing-library/user-event");
  await userEvent.setup({ delay: null }).click(await recap().findByRole("checkbox"));
}

describe("Page de paiement : offre en cours", () => {
  it("prix barré sur la carte et dans le récapitulatif, échéancier avec l'offre", async () => {
    const offre = { libelle: "Offre de lancement", fin: "2099-12-31T22:59:00Z", cycles: 3, cumulable_code: true };
    sb.repondreRpc("offres_abonnement_publiques", ok([
      { formule: "signature", periode: "mensuel", prix_base_centimes: 2900, prix_centimes: 1900, offre },
    ]));
    sb.repondreRpc("apercu_commande", ok({ prix_base_centimes: 2900, offre, prix_centimes: 1900, remise_centimes: 0, total_centimes: 1900, code: null }));
    await ouvrir();
    const carte = choix("Formule", /Signature/);
    await waitFor(() => expect(carte.querySelector("[data-prix-offre]")).not.toBeNull());
    expect(within(carte).getByText("Offre de lancement")).toBeInTheDocument();

    await waitFor(() => expect(espaces(total().textContent)).toBe("19 €"));
    expect(recap().getByText(/^29/).closest("s")).not.toBeNull();
    expect(espaces(recap().getByText(/les 3 premiers mois, jusqu'au/).textContent)).toBe("Offre de lancement · les 3 premiers mois, jusqu'au 31 déc. 2099");
    expect(espaces(recap().getByText(/^Puis/).textContent)).toBe("Puis 19 € par mois pendant 2 mois, et 29 € ensuite.");
  });

  it("un code non cumulable avec l'offre est expliqué", async () => {
    sb.repondreRpc("apercu_commande", (p?: Record<string, unknown>) =>
      ok({ prix_base_centimes: 2900, offre: null, prix_centimes: 2900, remise_centimes: 0, total_centimes: 2900, code: p?.p_code ? { valide: false, code: p.p_code, motif: "non_cumulable" } : null }),
    );
    const { utilisateur } = await ouvrir();
    await utilisateur.click(recap().getByRole("button", { name: "J'ai un code promo" }));
    await utilisateur.type(recap().getByLabelText("Code promo"), "MOITIE{Enter}");
    expect(await recap().findByText("Ce code ne s'ajoute pas à l'offre en cours.")).toBeInTheDocument();
  });
});

describe("Page de paiement : commande en attente", () => {
  it("rappelle la commande en attente et permet de l'annuler", async () => {
    formuleActuelle = {
      ...formuleActuelle,
      commande: { id: "c-ancienne", formule: "signature", periode: "annuel", prix_centimes: 29000, remise_centimes: 0, total_centimes: 29000, statut: "en_attente", created_at: "2026-11-20T10:00:00Z" },
    };
    const { utilisateur } = await ouvrir();
    const bandeau = screen.getByRole("status");
    expect(espaces(bandeau.textContent)).toContain("Commande en attente de paiement du 20 nov. 2026 : Signature, facturation annuelle, 290 €. Une nouvelle commande la remplace.");
    await utilisateur.click(within(bandeau).getByRole("button", { name: "Annuler la commande" }));
    await waitFor(() => expect(sb.appelsRpc("annuler_commande")[0].params).toEqual({ p_commande: "c-ancienne" }));
  });

  it("annonce une base non migrée", async () => {
    sb.repondreRpc("ma_formule", echec("Could not find the function public.ma_formule", "PGRST202"));
    rendre(<PaiementPage />, { route: "/espace/abonnement/paiement" });
    expect(await screen.findByText("La page de paiement n'a pas pu s'ouvrir")).toBeInTheDocument();
  });
});
