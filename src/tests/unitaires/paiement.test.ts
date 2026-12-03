import { describe, expect, it } from "vitest";
import { TARIFS } from "@/lib/abonnement";
import { dureeOffre, dureeRemise, echeancier, euros, libelleRemise, libelleValidation, normaliserCode, suiteDuPaiement, type CodeEvalue } from "@/lib/paiement";
import { annulerCommande, apercuCommande, creerCommande, lireCommande, offresAbonnement } from "@/lib/paiementService";
import { maFormule } from "@/lib/pageSignatureService";
import { echec, ok, supabaseFactice as sb } from "@/tests/outils/supabaseFactice";

const espaces = (t: string) => t.replace(/\s/g, " ");
const code = (modif: Partial<Extract<CodeEvalue, { valide: true }>> = {}): Extract<CodeEvalue, { valide: true }> => ({
  valide: true,
  code: "LANCEMENT",
  libelle: "Offre de lancement",
  type: "pourcentage",
  valeur: 50,
  cycles: 1,
  fin: "2027-01-31",
  remiseCentimes: 1450,
  ...modif,
});

describe("Libellés du paiement", () => {
  it("normalise un code saisi", () => {
    expect(normaliserCode(" lancement 2027 ")).toBe("LANCEMENT2027");
    expect(normaliserCode("noël-25")).toBe("NOL-25");
    expect(normaliserCode("A".repeat(50))).toHaveLength(32);
  });

  it("écrit les montants en euros", () => {
    expect(espaces(euros(2900))).toBe("29 €");
    expect(espaces(euros(1450))).toBe("14,50 €");
    expect(espaces(euros(0))).toBe("0 €");
  });

  it("décrit la durée d'une remise", () => {
    expect(dureeRemise(1, "mensuel")).toBe("sur le premier mois");
    expect(dureeRemise(3, "mensuel")).toBe("sur les 3 premiers mois");
    expect(dureeRemise(1, "annuel")).toBe("sur la première année");
    expect(dureeRemise(2, "annuel")).toBe("sur les 2 premières années");
    expect(libelleRemise(code({ cycles: 3 }), "mensuel")).toBe("−50 % sur les 3 premiers mois");
    expect(espaces(libelleRemise(code({ type: "montant", valeur: 500 }), "annuel"))).toBe("−5 € sur la première année");
  });

  it("annonce ce qui sera réglé ensuite", () => {
    const base = { periode: "mensuel" as const, prixBaseCentimes: 2900, prixCentimes: 2900, offre: null, code: null };
    expect(espaces(suiteDuPaiement(base))).toBe("Puis 29 € par mois, sans engagement.");
    expect(espaces(suiteDuPaiement({ ...base, periode: "annuel", prixBaseCentimes: 29000, prixCentimes: 29000 }))).toBe("Puis 290 € par an, renouvelé chaque année.");
    expect(espaces(suiteDuPaiement({ ...base, code: code() }))).toBe("Puis 29 € par mois.");
    expect(espaces(suiteDuPaiement({ ...base, code: code({ cycles: 3 }) }))).toBe("Puis 14,50 € par mois pendant 2 mois, et 29 € ensuite.");
    expect(espaces(suiteDuPaiement({ periode: "annuel", prixBaseCentimes: 29000, prixCentimes: 29000, offre: null, code: code({ cycles: 2 }) }))).toBe(
      "Puis 145 € par an pendant 1 an, et 290 € ensuite.",
    );
  });

  it("tient compte de l'offre en cours, seule ou avec un code", () => {
    const offre = (cycles: number | null) => ({ libelle: "Lancement", fin: "2026-12-31T22:59:00Z", cycles });
    const base = { periode: "mensuel" as const, prixBaseCentimes: 2900, prixCentimes: 1900, code: null };
    expect(espaces(suiteDuPaiement({ ...base, offre: offre(1) }))).toBe("Puis 29 € par mois.");
    expect(espaces(suiteDuPaiement({ ...base, offre: offre(3) }))).toBe("Puis 19 € par mois pendant 2 mois, et 29 € ensuite.");
    expect(espaces(suiteDuPaiement({ ...base, offre: offre(null) }))).toBe("Puis 19 € par mois.");
    // Code à −50 % sur 2 mois, offre sur 4 mois : 9,50 € ×2, puis 19 € ×2, puis 29 €.
    expect(espaces(suiteDuPaiement({ ...base, offre: offre(4), code: code({ cycles: 2 }) }))).toBe(
      "Puis 9,50 € par mois pendant 1 mois, puis 19 € pendant 2 mois, et 29 € ensuite.",
    );
    expect(echeancier({ ...base, offre: offre(2), code: code({ type: "montant", valeur: 2500, cycles: 3 }) }, 4)).toEqual([0, 0, 400, 2900]);
  });

  it("décrit la durée d'une offre", () => {
    const offre = (cycles: number | null) => ({ libelle: "L", fin: "2026-12-31", cycles });
    expect(dureeOffre(offre(1), "mensuel")).toBe("le premier mois");
    expect(dureeOffre(offre(3), "mensuel")).toBe("les 3 premiers mois");
    expect(dureeOffre(offre(1), "annuel")).toBe("la première année");
    expect(dureeOffre(offre(null), "annuel")).toBe("tant que vous restez abonné");
  });

  it("nomme le bouton de validation selon le montant et le mode de paiement", () => {
    expect(espaces(libelleValidation(2900))).toBe("Payer 29 €");
    expect(espaces(libelleValidation(0))).toBe("Continuer · 0 € aujourd'hui");
    expect(espaces(libelleValidation(2900, "manuel"))).toBe("Valider ma commande · 29 €");
    expect(libelleValidation(0, "manuel")).toBe("Activer ma formule");
  });

  it("les tarifs affichés sont ceux de la base (tarif_centimes)", () => {
    expect(TARIFS).toEqual({ essentiel: { mensuel: 19, annuel: 190 }, signature: { mensuel: 29, annuel: 290 } });
  });
});

describe("Service de paiement", () => {
  it("demande l'aperçu à la base, code compris", async () => {
    sb.repondreRpc("apercu_commande", ok({
      prix_centimes: 2900,
      remise_centimes: 1450,
      total_centimes: 1450,
      code: { valide: true, code: "LANCEMENT", libelle: "Lancement", type: "pourcentage", valeur: 50, cycles: 3, fin: "2027-01-31", remise_centimes: 1450 },
    }));
    const a = await apercuCommande("signature", "mensuel", "LANCEMENT");
    expect(sb.appelsRpc("apercu_commande")[0].params).toEqual({ p_formule: "signature", p_periode: "mensuel", p_code: "LANCEMENT" });
    expect(a).toEqual({
      formule: "signature",
      periode: "mensuel",
      prixBaseCentimes: 2900,
      offre: null,
      prixCentimes: 2900,
      remiseCentimes: 1450,
      totalCentimes: 1450,
      code: { valide: true, code: "LANCEMENT", libelle: "Lancement", type: "pourcentage", valeur: 50, cycles: 3, fin: "2027-01-31", remiseCentimes: 1450 },
    });
  });

  it("lit un code refusé", async () => {
    sb.repondreRpc("apercu_commande", ok({ prix_centimes: 2900, remise_centimes: 0, total_centimes: 2900, code: { valide: false, code: "NOEL", motif: "expire" } }));
    expect((await apercuCommande("signature", "mensuel", "NOEL")).code).toEqual({ valide: false, code: "NOEL", motif: "expire" });
  });

  it("crée la commande avec le code et le nom pour la facture", async () => {
    sb.repondreRpc("creer_commande", ok({ id: "c1", formule: "signature", periode: "annuel", prix_centimes: 29000, remise_centimes: 0, total_centimes: 29000, statut: "en_attente", created_at: "2026-11-23T10:00:00Z" }));
    const c = await creerCommande({ formule: "signature", periode: "annuel", code: null, nomFacture: "Atelier Cyp" });
    expect(sb.appelsRpc("creer_commande")[0].params).toEqual({ p_formule: "signature", p_periode: "annuel", p_code: null, p_nom_facture: "Atelier Cyp" });
    expect(c).toMatchObject({ id: "c1", statut: "en_attente", totalCentimes: 29000 });
  });

  it("traduit les refus de la base", async () => {
    sb.repondreRpc("creer_commande", echec("code_expire", "P0001"));
    await expect(creerCommande({ formule: "signature", periode: "mensuel", code: "NOEL", nomFacture: "" })).rejects.toThrow("Ce code a expiré.");
    sb.repondreRpc("apercu_commande", echec("trop_essais", "P0001"));
    await expect(apercuCommande("signature", "mensuel", "X")).rejects.toThrow("Trop d'essais de codes. Réessayez dans une heure.");
    sb.repondreRpc("annuler_commande", echec("commande_introuvable", "P0001"));
    await expect(annulerCommande("c1")).rejects.toThrow("Cette commande n'existe plus.");
    sb.repondreRpc("apercu_commande", echec("Could not find the function public.apercu_commande", "PGRST202"));
    await expect(apercuCommande("signature", "mensuel")).rejects.toThrow(/migration du paiement/);
  });

  it("lit une commande, et rien quand il n'y en a pas", () => {
    expect(lireCommande(null)).toBeNull();
    expect(lireCommande({ id: "c", formule: "x", periode: "y", prix_centimes: 1900, total_centimes: 1900, statut: "payee", jusqua: "2027-01-01" })).toMatchObject({
      formule: "essentiel",
      periode: "mensuel",
      statut: "payee",
      remiseCentimes: 0,
      jusqua: "2027-01-01",
    });
  });

  it("lit les prix du moment, offre comprise, et garde les prix de base sans la migration", async () => {
    sb.repondreRpc("offres_abonnement_publiques", ok([
      { formule: "essentiel", periode: "mensuel", prix_base_centimes: 1900, prix_centimes: 1900, offre: null },
      { formule: "signature", periode: "mensuel", prix_base_centimes: 2900, prix_centimes: 1900, offre: { libelle: "Lancement", fin: "2026-12-31T22:59:00Z", cycles: 3, cumulable_code: true } },
    ]));
    const grille = await offresAbonnement();
    expect(grille.signature.mensuel).toEqual({ baseCentimes: 2900, prixCentimes: 1900, offre: { libelle: "Lancement", fin: "2026-12-31T22:59:00Z", cycles: 3 } });
    expect(grille.signature.annuel).toEqual({ baseCentimes: 29000, prixCentimes: 29000, offre: null });

    sb.repondreRpc("offres_abonnement_publiques", echec("Could not find the function", "PGRST202"));
    expect((await offresAbonnement()).signature.mensuel).toEqual({ baseCentimes: 2900, prixCentimes: 2900, offre: null });
  });

  it("la formule du pro inclut sa commande en attente", async () => {
    sb.repondreRpc("ma_formule", ok({ formule: "essentiel", jusqua: null, commande: { id: "c1", formule: "signature", periode: "mensuel", prix_centimes: 2900, total_centimes: 2900, statut: "en_attente" }, deja_paye: true }));
    const f = await maFormule();
    expect(f.commande).toMatchObject({ id: "c1", formule: "signature" });
    expect(f.dejaPaye).toBe(true);
  });
});
