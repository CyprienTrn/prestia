import { describe, expect, it, vi } from "vitest";
import {
  ErreurPaiement,
  ErreurStripe,
  abonnementDeFacture,
  clientStripe,
  demarrerPaiement,
  encoderParams,
  libelleReduction,
  ouvrirGestion,
  periodeDeFacture,
  repondrePaiement,
  repondreWebhook,
  signerPourTest,
  siteDeRetour,
  traiterEvenement,
  verifierSignature,
  type Base,
  type ClientStripe,
  type Config,
  type EvenementStripe,
} from "../../../supabase/functions/_shared/stripe";

/* ------------------------------------------------------------------ */
/* Doublures                                                           */
/* ------------------------------------------------------------------ */

type Appel = { methode: string; chemin: string; params?: Record<string, unknown>; options?: { idempotence?: string } };

function stripeFactice(reponses: Record<string, (a: Appel) => unknown> = {}) {
  const appels: Appel[] = [];
  const stripe: ClientStripe = {
    async requete(methode, chemin, params, options) {
      const appel = { methode, chemin, params, options };
      appels.push(appel);
      const cle = Object.keys(reponses).find((k) => `${methode} ${chemin}`.startsWith(k));
      const r = cle ? reponses[cle](appel) : {};
      if (r instanceof Error) throw r;
      return r as never;
    },
  };
  return { stripe, appels, appel: (debut: string) => appels.find((a) => `${a.methode} ${a.chemin}`.startsWith(debut)) };
}

function baseFactice(reponses: Record<string, (p: Record<string, unknown>) => unknown> = {}) {
  const appels: Array<{ nom: string; params: Record<string, unknown> }> = [];
  const base: Base = {
    async rpc<T>(nom: string, params: Record<string, unknown> = {}) {
      appels.push({ nom, params });
      const r = reponses[nom]?.(params);
      if (r instanceof Error) throw r;
      return (r ?? null) as T;
    },
  };
  return { base, appels, appel: (nom: string) => appels.find((a) => a.nom === nom) };
}

const CONFIG: Config = { site: "https://prestia.fr", cleTest: true };

const COMMANDE = {
  id: "cmd-1",
  pro_id: "pro-1",
  formule: "signature",
  periode: "mensuel",
  prix_base_centimes: 2900,
  premier_montant: 2400,
  offre_libelle: null,
  code_promo: "MOINS5",
  client: null,
  session_precedente: null,
  email: "cyp@atelier.fr",
  nom: "Atelier Cyp",
  differe_jusqua: null,
};

/* ------------------------------------------------------------------ */
/* Client Stripe                                                       */
/* ------------------------------------------------------------------ */

describe("Stripe : client REST", () => {
  it("encode les paramètres imbriqués comme Stripe les attend", () => {
    expect(
      decodeURIComponent(
        encoderParams({
          mode: "subscription",
          line_items: [{ quantity: 1, price_data: { recurring: { interval: "month" } } }],
          discounts: undefined,
          vide: null,
          actif: true,
          preferred_locales: ["fr"],
        }),
      ),
    ).toBe("mode=subscription&line_items[0][quantity]=1&line_items[0][price_data][recurring][interval]=month&actif=true&preferred_locales[0]=fr");
    expect(encoderParams({ url: "https://p.fr/r?session_id={CHECKOUT_SESSION_ID}" })).toBe("url=https%3A%2F%2Fp.fr%2Fr%3Fsession_id%3D%7BCHECKOUT_SESSION_ID%7D");
  });

  it("POST : formulaire, clé secrète, clé d'idempotence", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "cus_1" }), { status: 200 }));
    const r = await clientStripe("sk_test_x", f).requete("POST", "/customers", { email: "a@b.fr" }, { idempotence: "client-1" });
    expect(r).toEqual({ id: "cus_1" });
    expect(f).toHaveBeenCalledWith("https://api.stripe.com/v1/customers", {
      method: "POST",
      headers: { Authorization: "Bearer sk_test_x", "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": "client-1" },
      body: "email=a%40b.fr",
    });
  });

  it("GET et DELETE : paramètres dans l'adresse", async () => {
    const f = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await clientStripe("sk", f).requete("DELETE", "/subscriptions/sub_1", { prorate: true });
    expect(f.mock.calls[0][0]).toBe("https://api.stripe.com/v1/subscriptions/sub_1?prorate=true");
    expect(f.mock.calls[0][1].body).toBeUndefined();
  });

  it("une erreur de Stripe garde son message, son statut et son code", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "No such customer", code: "resource_missing" } }), { status: 404 }));
    await expect(clientStripe("sk", f).requete("GET", "/customers/x")).rejects.toMatchObject({ message: "No such customer", statut: 404, code: "resource_missing" });
  });
});

/* ------------------------------------------------------------------ */
/* Signature                                                           */
/* ------------------------------------------------------------------ */

describe("Stripe : signature des webhooks", () => {
  const corps = JSON.stringify({ id: "evt_1" });
  const t = 1_800_000_000;

  it("accepte une signature valide, refuse le reste", async () => {
    const entete = await signerPourTest(corps, "whsec_a", t);
    expect(await verifierSignature(corps, entete, "whsec_a", t)).toBe(true);
    expect(await verifierSignature(corps, entete, "whsec_b", t)).toBe(false);
    expect(await verifierSignature(`${corps} `, entete, "whsec_a", t)).toBe(false);
    expect(await verifierSignature(corps, null, "whsec_a", t)).toBe(false);
    expect(await verifierSignature(corps, entete, "", t)).toBe(false);
  });

  it("refuse un événement rejoué trop tard", async () => {
    const entete = await signerPourTest(corps, "whsec_a", t);
    expect(await verifierSignature(corps, entete, "whsec_a", t + 299)).toBe(true);
    expect(await verifierSignature(corps, entete, "whsec_a", t + 301)).toBe(false);
  });

  it("plusieurs signatures (changement de secret) : une seule valide suffit", async () => {
    const bonne = (await signerPourTest(corps, "whsec_a", t)).split(",")[1];
    expect(await verifierSignature(corps, `t=${t},v1=${"0".repeat(64)},${bonne}`, "whsec_a", t)).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Page de paiement                                                    */
/* ------------------------------------------------------------------ */

describe("Stripe : ouvrir la page de paiement", () => {
  it("adresse de retour : le site, ou localhost en mode test seulement", () => {
    expect(siteDeRetour("https://prestia.fr/", CONFIG)).toBe("https://prestia.fr");
    expect(siteDeRetour("http://localhost:5173", CONFIG)).toBe("http://localhost:5173");
    expect(siteDeRetour("http://localhost:5173", { ...CONFIG, cleTest: false })).toBe("https://prestia.fr");
    expect(siteDeRetour("https://pirate.test", CONFIG)).toBe("https://prestia.fr");
    expect(siteDeRetour(undefined, CONFIG)).toBe("https://prestia.fr");
  });

  it("libellé de la réduction", () => {
    expect(libelleReduction({ offre_libelle: "Offre de lancement", code_promo: "X" })).toBe("Offre de lancement");
    expect(libelleReduction({ offre_libelle: null, code_promo: "MOINS5" })).toBe("Code MOINS5");
    expect(libelleReduction({ offre_libelle: "a".repeat(50), code_promo: null })).toHaveLength(40);
  });

  it("nouveau client : client, produit, bon de réduction pour le premier paiement, session, adresse de retour", async () => {
    const { base, appel: rpc } = baseFactice({ stripe_commande_a_payer: () => COMMANDE });
    const s = stripeFactice({
      "POST /customers": () => ({ id: "cus_1" }),
      "POST /products": () => new ErreurStripe("exists", 400, "resource_already_exists"),
      "POST /coupons": () => ({ id: "co_1" }),
      "POST /checkout/sessions": () => ({ id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1" }),
    });
    const r = await demarrerPaiement({ userId: "u-1", commandeId: "cmd-1", origine: "http://localhost:5173" }, { base, stripe: s.stripe, config: CONFIG });

    expect(r).toEqual({ url: "https://checkout.stripe.com/c/pay/cs_1" });
    expect(rpc("stripe_commande_a_payer")?.params).toEqual({ p_commande: "cmd-1", p_user: "u-1" });
    expect(s.appel("POST /customers")).toMatchObject({
      params: { email: "cyp@atelier.fr", name: "Atelier Cyp", preferred_locales: ["fr"], metadata: { pro_id: "pro-1" } },
      options: { idempotence: "client-pro-1" },
    });
    expect(rpc("stripe_noter_client")?.params).toEqual({ p_pro: "pro-1", p_client: "cus_1" });
    expect(s.appel("POST /products")?.params).toMatchObject({ id: "prestia_signature", name: "Prestia Signature" });
    expect(s.appel("POST /coupons")?.params).toEqual({
      amount_off: 500,
      currency: "eur",
      duration: "once",
      max_redemptions: 1,
      name: "Code MOINS5",
      metadata: { commande_id: "cmd-1" },
    });
    expect(s.appel("POST /checkout/sessions")?.params).toEqual({
      mode: "subscription",
      customer: "cus_1",
      client_reference_id: "cmd-1",
      locale: "fr",
      line_items: [{ quantity: 1, price_data: { currency: "eur", product: "prestia_signature", unit_amount: 2900, recurring: { interval: "month" } } }],
      discounts: [{ coupon: "co_1" }],
      subscription_data: { metadata: { commande_id: "cmd-1", pro_id: "pro-1", formule: "signature", periode: "mensuel" }, trial_end: undefined },
      metadata: { commande_id: "cmd-1" },
      success_url: "http://localhost:5173/espace/abonnement/paiement/retour?commande=cmd-1&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "http://localhost:5173/espace/abonnement/paiement?formule=signature&periode=mensuel&interrompu=1",
    });
    expect(rpc("stripe_noter_session")?.params).toEqual({ p_commande: "cmd-1", p_session: "cs_1", p_differe: null });
  });

  it("client connu, sans réduction, ancienne page fermée, facturation annuelle", async () => {
    const { base } = baseFactice({
      stripe_commande_a_payer: () => ({ ...COMMANDE, periode: "annuel", prix_base_centimes: 29000, premier_montant: 29000, client: "cus_9", session_precedente: "cs_0" }),
    });
    const s = stripeFactice({ "POST /checkout/sessions": () => ({ id: "cs_2", url: "u" }), "POST /checkout/sessions/cs_0/expire": () => new ErreurStripe("déjà expirée", 400) });
    await demarrerPaiement({ userId: "u-1", commandeId: "cmd-1" }, { base, stripe: s.stripe, config: CONFIG });
    expect(s.appel("POST /customers")).toBeUndefined();
    expect(s.appel("POST /coupons")).toBeUndefined();
    expect(s.appel("POST /checkout/sessions/cs_0/expire")).toBeDefined();
    const session = s.appels.find((a) => a.chemin === "/checkout/sessions")!.params!;
    expect(session.customer).toBe("cus_9");
    expect(session.discounts).toBeUndefined();
    expect(session).toMatchObject({ line_items: [{ price_data: { unit_amount: 29000, recurring: { interval: "year" } } }] });
    expect(session.success_url).toBe("https://prestia.fr/espace/abonnement/paiement/retour?commande=cmd-1&session_id={CHECKOUT_SESSION_ID}");
  });

  it("formule déjà payée jusqu'à une date : premier prélèvement différé, remise reportée sur ce prélèvement", async () => {
    const { base, appel: rpc } = baseFactice({
      stripe_commande_a_payer: () => ({ ...COMMANDE, client: "cus_1", differe_jusqua: "2027-01-31T10:00:00Z" }),
    });
    const s = stripeFactice({ "POST /checkout/sessions": () => ({ id: "cs_3", url: "u" }) });
    await demarrerPaiement({ userId: "u-1", commandeId: "cmd-1" }, { base, stripe: s.stripe, config: CONFIG });
    expect(s.appel("POST /coupons")).toBeUndefined();
    expect(s.appels.find((a) => a.chemin === "/checkout/sessions")!.params).toMatchObject({
      subscription_data: { trial_end: Date.UTC(2027, 0, 31, 10) / 1000 },
    });
    expect(rpc("stripe_noter_session")?.params.p_differe).toBe("2027-01-31T10:00:00Z");
  });

  it("en test, avec STRIPE_HORLOGES_TEST : le client reçoit une horloge de test", async () => {
    const { base } = baseFactice({ stripe_commande_a_payer: () => COMMANDE });
    const s = stripeFactice({
      "POST /test_helpers/test_clocks": () => ({ id: "clock_1" }),
      "POST /customers": () => ({ id: "cus_1" }),
      "POST /checkout/sessions": () => ({ id: "cs", url: "u" }),
    });
    const maintenant = () => new Date("2026-11-23T12:00:00Z");
    await demarrerPaiement({ userId: "u", commandeId: "cmd-1" }, { base, stripe: s.stripe, config: { ...CONFIG, horlogesTest: true }, maintenant });
    expect(s.appel("POST /test_helpers/test_clocks")?.params).toMatchObject({ frozen_time: Date.UTC(2026, 10, 23, 12) / 1000 });
    expect(s.appel("POST /customers")?.params).toMatchObject({ test_clock: "clock_1" });

    const s2 = stripeFactice({ "POST /customers": () => ({ id: "cus_1" }), "POST /checkout/sessions": () => ({ id: "cs", url: "u" }) });
    await demarrerPaiement({ userId: "u", commandeId: "cmd-1" }, { base, stripe: s2.stripe, config: { ...CONFIG, cleTest: false, horlogesTest: true } });
    expect(s2.appel("POST /test_helpers")).toBeUndefined();
  });

  it("refus de la base traduits : déjà abonné, commande d'un autre", async () => {
    const s = stripeFactice();
    for (const [message, code, statut] of [
      ["deja_abonne", "deja_abonne", 409],
      ["commande_introuvable", "commande_introuvable", 404],
      ["commande_deja_traitee", "commande_deja_traitee", 409],
    ] as const) {
      const { base } = baseFactice({ stripe_commande_a_payer: () => new Error(message) });
      await expect(demarrerPaiement({ userId: "u", commandeId: "c" }, { base, stripe: s.stripe, config: CONFIG })).rejects.toMatchObject({ code, statut });
    }
    expect(s.appels).toHaveLength(0);
  });

  it("espace de gestion : seulement avec un client Stripe", async () => {
    const s = stripeFactice({ "POST /billing_portal/sessions": () => ({ url: "https://billing.stripe.com/p/1" }) });
    const { base: sans } = baseFactice({ stripe_client_de: () => null });
    await expect(ouvrirGestion({ userId: "u" }, { base: sans, stripe: s.stripe, config: CONFIG })).rejects.toEqual(new ErreurPaiement("aucun_abonnement", 404));
    const { base } = baseFactice({ stripe_client_de: () => "cus_1" });
    expect(await ouvrirGestion({ userId: "u", origine: "http://localhost:5173" }, { base, stripe: s.stripe, config: CONFIG })).toEqual({ url: "https://billing.stripe.com/p/1" });
    expect(s.appel("POST /billing_portal/sessions")?.params).toEqual({ customer: "cus_1", locale: "fr", return_url: "http://localhost:5173/espace/abonnement" });
  });
});

/* ------------------------------------------------------------------ */
/* Webhook                                                             */
/* ------------------------------------------------------------------ */

const evt = (type: string, object: Record<string, unknown>, id = "evt_1"): EvenementStripe => ({ id, type, data: { object } });

const factureBasil = (extra: Record<string, unknown> = {}) => ({
  id: "in_2",
  status: "draft",
  billing_reason: "subscription_cycle",
  customer: "cus_1",
  currency: "eur",
  amount_paid: 2400,
  hosted_invoice_url: "https://invoice.stripe.com/i/1",
  invoice_pdf: "https://pay.stripe.com/invoice/1/pdf",
  parent: { subscription_details: { subscription: "sub_1", metadata: { commande_id: "cmd-1" } } },
  lines: { data: [{ period: { start: 1_800_000_000, end: 1_802_592_000 } }, { period: { start: 1_800_000_100, end: 1_800_000_100 } }] },
  ...extra,
});

describe("Stripe : webhook", () => {
  it("lit l'abonnement d'une facture, avant et après la version basil de l'API", () => {
    expect(abonnementDeFacture(factureBasil())).toBe("sub_1");
    expect(abonnementDeFacture({ id: "in", subscription: "sub_ancien" })).toBe("sub_ancien");
    expect(abonnementDeFacture({ id: "in", subscription: { id: "sub_objet" } })).toBe("sub_objet");
    expect(abonnementDeFacture({ id: "in" })).toBeNull();
    expect(periodeDeFacture(factureBasil())).toEqual({ debut: new Date(1_800_000_000_000).toISOString(), fin: new Date(1_802_592_000_000).toISOString() });
  });

  it("session terminée : commande réglée, ancien abonnement arrêté tout de suite (changement de formule)", async () => {
    const { base, appel } = baseFactice({ stripe_session_terminee: () => ({ remplaces: ["sub_old", "sub_parti"], differe: false }) });
    const s = stripeFactice({ "DELETE /subscriptions/sub_parti": () => new ErreurStripe("No such subscription", 404, "resource_missing") });
    await traiterEvenement(
      evt("checkout.session.completed", { id: "cs_1", mode: "subscription", customer: "cus_1", subscription: "sub_new", metadata: { commande_id: "cmd-1" } }),
      { base, stripe: s.stripe },
    );
    expect(appel("stripe_session_terminee")?.params).toEqual({ p_commande: "cmd-1", p_session: "cs_1", p_client: "cus_1", p_abonnement: "sub_new" });
    expect(s.appel("DELETE /subscriptions/sub_old")?.params).toEqual({ prorate: true });
    expect(appel("stripe_evenement_nouveau")?.params).toEqual({ p_id: "evt_1", p_type: "checkout.session.completed" });
  });

  it("session terminée avec début différé : l'ancien abonnement s'arrête à la fin de sa période", async () => {
    const { base } = baseFactice({ stripe_session_terminee: () => ({ remplaces: ["sub_old"], differe: true }) });
    const s = stripeFactice();
    await traiterEvenement(evt("checkout.session.completed", { id: "cs", mode: "subscription", client_reference_id: "cmd-1" }), { base, stripe: s.stripe });
    expect(s.appel("POST /subscriptions/sub_old")).toMatchObject({ params: { cancel_at_period_end: true }, options: { idempotence: "arret-sub_old" } });
    expect(s.appel("DELETE")).toBeUndefined();
  });

  it("une session de paiement unique (hors abonnement) est ignorée", async () => {
    const { base, appel } = baseFactice();
    expect(await traiterEvenement(evt("checkout.session.completed", { id: "cs", mode: "payment" }), { base, stripe: stripeFactice().stripe })).toBe("ignoré");
    expect(appel("stripe_session_terminee")).toBeUndefined();
  });

  it("renouvellement en brouillon : la remise prévue est retirée de la facture, une seule fois", async () => {
    const { base, appel } = baseFactice({ stripe_facture_creee: () => ({ cycle: 2, remise: 500, libelle: "Code MOINS5" }) });
    const s = stripeFactice();
    await traiterEvenement(evt("invoice.created", factureBasil()), { base, stripe: s.stripe });
    expect(appel("stripe_facture_creee")?.params).toEqual({ p_commande: "cmd-1", p_facture: "in_2", p_raison: "subscription_cycle" });
    expect(s.appel("POST /invoiceitems")).toEqual({
      methode: "POST",
      chemin: "/invoiceitems",
      params: { customer: "cus_1", invoice: "in_2", amount: -500, currency: "eur", description: "Code MOINS5" },
      options: { idempotence: "remise-in_2" },
    });
  });

  it("pas de ligne ajoutée : premier paiement, remise nulle, facture déjà finalisée, facture hors abonnement", async () => {
    for (const [facture, remise] of [
      [factureBasil({ billing_reason: "subscription_create" }), 500],
      [factureBasil(), 0],
      [factureBasil({ status: "open" }), 500],
    ] as const) {
      const { base } = baseFactice({ stripe_facture_creee: () => ({ cycle: 1, remise, libelle: "x" }) });
      const s = stripeFactice();
      await traiterEvenement(evt("invoice.created", facture), { base, stripe: s.stripe });
      expect(s.appel("POST /invoiceitems")).toBeUndefined();
    }
    const { base, appel } = baseFactice();
    await traiterEvenement(evt("invoice.created", factureBasil({ billing_reason: "manual" })), { base, stripe: stripeFactice().stripe });
    expect(appel("stripe_facture_creee")).toBeUndefined();
  });

  it("retrouve la commande : anciennes métadonnées, puis la base, puis l'abonnement chez Stripe", async () => {
    const ancienne = { id: "in", billing_reason: "subscription_cycle", subscription: "sub_1", subscription_details: { metadata: { commande_id: "cmd-ancien" } } };
    const b1 = baseFactice({ stripe_facture_creee: () => ({ remise: 0 }) });
    await traiterEvenement(evt("invoice.created", ancienne), { base: b1.base, stripe: stripeFactice().stripe });
    expect(b1.appel("stripe_facture_creee")?.params.p_commande).toBe("cmd-ancien");

    const sansMeta = { id: "in", billing_reason: "subscription_cycle", subscription: "sub_1" };
    const b2 = baseFactice({ stripe_commande_de_abonnement: () => "cmd-base", stripe_facture_creee: () => ({ remise: 0 }) });
    await traiterEvenement(evt("invoice.created", sansMeta), { base: b2.base, stripe: stripeFactice().stripe });
    expect(b2.appel("stripe_facture_creee")?.params.p_commande).toBe("cmd-base");

    const b3 = baseFactice({ stripe_commande_de_abonnement: () => null, stripe_facture_creee: () => ({ remise: 0 }) });
    const s3 = stripeFactice({ "GET /subscriptions/sub_1": () => ({ metadata: { commande_id: "cmd-stripe" } }) });
    await traiterEvenement(evt("invoice.created", sansMeta), { base: b3.base, stripe: s3.stripe });
    expect(b3.appel("stripe_facture_creee")?.params.p_commande).toBe("cmd-stripe");

    const b4 = baseFactice({ stripe_commande_de_abonnement: () => null });
    const s4 = stripeFactice({ "GET /subscriptions/sub_1": () => ({ metadata: {} }) });
    expect(await traiterEvenement(evt("invoice.created", sansMeta), { base: b4.base, stripe: s4.stripe })).toBe("ignoré");
  });

  it("facture payée : période, montant, liens de la facture", async () => {
    const { base, appel } = baseFactice();
    await traiterEvenement(evt("invoice.paid", factureBasil({ status: "paid" })), { base, stripe: stripeFactice().stripe });
    expect(appel("stripe_facture_payee")?.params).toEqual({
      p_commande: "cmd-1",
      p_facture: "in_2",
      p_raison: "subscription_cycle",
      p_montant: 2400,
      p_debut: new Date(1_800_000_000_000).toISOString(),
      p_fin: new Date(1_802_592_000_000).toISOString(),
      p_url: "https://invoice.stripe.com/i/1",
      p_pdf: "https://pay.stripe.com/invoice/1/pdf",
      p_abonnement: "sub_1",
      p_client: "cus_1",
    });
  });

  it("échec de paiement, arrêt demandé, abonnement terminé", async () => {
    const { base, appels } = baseFactice();
    const s = stripeFactice().stripe;
    await traiterEvenement(evt("invoice.payment_failed", factureBasil({ status: "open" })), { base, stripe: s });
    await traiterEvenement(evt("customer.subscription.updated", { id: "sub_1", status: "active", cancel_at_period_end: true }), { base, stripe: s });
    await traiterEvenement(evt("customer.subscription.updated", { id: "sub_1", status: "past_due", cancel_at_period_end: false, cancel_at: null }), { base, stripe: s });
    await traiterEvenement(evt("customer.subscription.deleted", { id: "sub_1", status: "canceled", cancel_at_period_end: true }), { base, stripe: s });
    expect(appels.filter((a) => a.nom !== "stripe_evenement_nouveau").map((a) => [a.nom, a.params])).toEqual([
      ["stripe_facture_echouee", { p_commande: "cmd-1", p_facture: "in_2", p_raison: "subscription_cycle" }],
      ["stripe_abonnement_maj", { p_abonnement: "sub_1", p_statut: "active", p_arret_prevu: true }],
      ["stripe_abonnement_maj", { p_abonnement: "sub_1", p_statut: "past_due", p_arret_prevu: false }],
      ["stripe_abonnement_maj", { p_abonnement: "sub_1", p_statut: "canceled", p_arret_prevu: false }],
    ]);
  });
});

/* ------------------------------------------------------------------ */
/* Réponses HTTP                                                       */
/* ------------------------------------------------------------------ */

describe("Stripe : fonctions HTTP", () => {
  const requete = (corps: unknown, jeton = "jeton") =>
    new Request("https://f.test/paiement-stripe", { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify(corps) });
  const utilisateur = async (j: string) => (j === "jeton" ? "u-1" : null);

  it("paiement : CORS, connexion obligatoire, Stripe non configuré", async () => {
    const options = await repondrePaiement(new Request("https://f.test", { method: "OPTIONS" }), { utilisateur, deps: null });
    expect(options.headers.get("Access-Control-Allow-Headers")).toContain("authorization");
    expect((await repondrePaiement(requete({ action: "payer" }), { utilisateur, deps: null })).status).toBe(503);
    const deps = { base: baseFactice().base, stripe: stripeFactice().stripe, config: CONFIG };
    const r = await repondrePaiement(requete({ action: "payer", commande_id: "c" }, "faux"), { utilisateur, deps });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ erreur: "non_connecte" });
  });

  it("paiement : adresse de la page Stripe, ou erreur expliquée", async () => {
    const { base } = baseFactice({ stripe_commande_a_payer: () => ({ ...COMMANDE, client: "cus_1" }) });
    const s = stripeFactice({ "POST /checkout/sessions": () => ({ id: "cs", url: "https://checkout.stripe.com/x" }) });
    const ok = await repondrePaiement(requete({ action: "payer", commande_id: "cmd-1", origine: "http://localhost:5173" }), { utilisateur, deps: { base, stripe: s.stripe, config: CONFIG } });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ url: "https://checkout.stripe.com/x" });

    const { base: deja } = baseFactice({ stripe_commande_a_payer: () => new Error("deja_abonne") });
    const r = await repondrePaiement(requete({ action: "payer", commande_id: "cmd-1" }), { utilisateur, deps: { base: deja, stripe: s.stripe, config: CONFIG } });
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erreur: "deja_abonne" });

    const enPanne = stripeFactice({ "POST /checkout/sessions": () => new ErreurStripe("Invalid API Key", 401) });
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    const p = await repondrePaiement(requete({ action: "payer", commande_id: "cmd-1" }), { utilisateur, deps: { base, stripe: enPanne.stripe, config: CONFIG } });
    expect(p.status).toBe(502);
    expect(await p.json()).toEqual({ erreur: "stripe" });
    erreur.mockRestore();
  });

  it("webhook : signature vérifiée avant tout, 200 si traité, 500 pour que Stripe réessaie", async () => {
    const corps = JSON.stringify(evt("customer.subscription.deleted", { id: "sub_1" }));
    const t = 1_800_000_000;
    const signe = (c: string, entete?: string) =>
      new Request("https://f.test/stripe-webhook", { method: "POST", headers: entete ? { "stripe-signature": entete } : {}, body: c });
    const { base, appels } = baseFactice();
    const deps = { base, stripe: stripeFactice().stripe };

    expect((await repondreWebhook(signe(corps, "t=1,v1=abc"), { secret: "whsec", deps, maintenant: t })).status).toBe(400);
    expect(appels).toHaveLength(0);

    const journal = vi.spyOn(console, "log").mockImplementation(() => {});
    const ok = await repondreWebhook(signe(corps, await signerPourTest(corps, "whsec", t)), { secret: "whsec", deps, maintenant: t });
    expect(ok.status).toBe(200);
    expect(appels.map((a) => a.nom)).toEqual(["stripe_abonnement_maj", "stripe_evenement_nouveau"]);
    journal.mockRestore();

    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    const { base: panne } = baseFactice({ stripe_abonnement_maj: () => new Error("base indisponible") });
    const ko = await repondreWebhook(signe(corps, await signerPourTest(corps, "whsec", t)), { secret: "whsec", deps: { base: panne, stripe: deps.stripe }, maintenant: t });
    expect(ko.status).toBe(500);
    erreur.mockRestore();

    expect((await repondreWebhook(signe(corps, await signerPourTest(corps, "whsec", t)), { secret: "whsec", deps: null, maintenant: t })).status).toBe(503);
  });
});
