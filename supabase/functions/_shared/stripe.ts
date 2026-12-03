// Paiement des abonnements avec Stripe : logique partagée par les fonctions « paiement-stripe » et « stripe-webhook ».
//
// Fichier autonome (aucun import) : il tourne dans Deno (fonctions Supabase) et dans Vitest (tests unitaires).
// Stripe est appelé directement par son API REST, sans bibliothèque : seuls quelques appels sont utiles ici.
//
// Principe des prix : Stripe facture toujours le prix habituel de la formule. Les remises (offre du moment,
// code promo) sont retirées par Prestia :
// - au premier paiement, par un bon de réduction à usage unique posé sur la page de paiement ;
// - aux renouvellements, par une ligne négative ajoutée à la facture pendant l'heure où Stripe la laisse en brouillon.
// La base calcule chaque montant (stripe_montant_cycle) : le navigateur n'envoie jamais de prix.

/* ------------------------------------------------------------------ */
/* Client Stripe minimal                                               */
/* ------------------------------------------------------------------ */

export type ParamsStripe = Record<string, unknown>;

/** Encode des paramètres imbriqués au format attendu par Stripe : line_items[0][price_data][currency]=eur. */
export function encoderParams(params: ParamsStripe): string {
  const paires: Array<[string, string]> = [];
  const ajouter = (cle: string, valeur: unknown) => {
    if (valeur === undefined || valeur === null) return;
    if (Array.isArray(valeur)) {
      valeur.forEach((v, i) => ajouter(`${cle}[${i}]`, v));
    } else if (typeof valeur === "object") {
      for (const [k, v] of Object.entries(valeur as Record<string, unknown>)) ajouter(`${cle}[${k}]`, v);
    } else {
      paires.push([cle, String(valeur)]);
    }
  };
  for (const [k, v] of Object.entries(params)) ajouter(k, v);
  return paires.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
}

export class ErreurStripe extends Error {
  readonly statut: number;
  readonly code?: string;
  constructor(message: string, statut: number, code?: string) {
    super(message);
    this.name = "ErreurStripe";
    this.statut = statut;
    this.code = code;
  }
}

export type ClientStripe = {
  requete<T = Record<string, unknown>>(
    methode: "GET" | "POST" | "DELETE",
    chemin: string,
    params?: ParamsStripe,
    options?: { idempotence?: string },
  ): Promise<T>;
};

export function clientStripe(cle: string, f: typeof fetch = fetch): ClientStripe {
  return {
    async requete(methode, chemin, params = {}, options = {}) {
      const corps = encoderParams(params);
      const url = `https://api.stripe.com/v1${chemin}${methode !== "POST" && corps ? `?${corps}` : ""}`;
      const entetes: Record<string, string> = { Authorization: `Bearer ${cle}` };
      if (methode === "POST") entetes["Content-Type"] = "application/x-www-form-urlencoded";
      if (options.idempotence) entetes["Idempotency-Key"] = options.idempotence;
      const reponse = await f(url, { method: methode, headers: entetes, body: methode === "POST" ? corps : undefined });
      const json = (await reponse.json().catch(() => ({}))) as { error?: { message?: string; code?: string } };
      if (!reponse.ok) {
        throw new ErreurStripe(json.error?.message ?? `Stripe a répondu ${reponse.status}`, reponse.status, json.error?.code);
      }
      return json as never;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Signature des webhooks                                              */
/* ------------------------------------------------------------------ */

const hex = (octets: ArrayBuffer) => [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, "0")).join("");

function egaliteConstante(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Vérifie l'en-tête Stripe-Signature (« t=…,v1=… ») : HMAC SHA-256 de « t.corps » avec le secret du webhook.
 * Refuse aussi un événement trop ancien (rejeu), au-delà de `tolerance` secondes.
 */
export async function verifierSignature(
  corps: string,
  entete: string | null,
  secret: string,
  maintenant = Math.floor(Date.now() / 1000),
  tolerance = 300,
): Promise<boolean> {
  if (!entete || !secret) return false;
  const morceaux = entete.split(",").map((m) => m.trim().split("=") as [string, string]);
  const t = Number(morceaux.find(([k]) => k === "t")?.[1]);
  const signatures = morceaux.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!Number.isFinite(t) || signatures.length === 0 || Math.abs(maintenant - t) > tolerance) return false;
  const encodeur = new TextEncoder();
  const cle = await crypto.subtle.importKey("raw", encodeur.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const attendue = hex(await crypto.subtle.sign("HMAC", cle, encodeur.encode(`${t}.${corps}`)));
  return signatures.some((s) => egaliteConstante(s, attendue));
}

/** Pour les tests : en-tête Stripe-Signature valide pour ce corps. */
export async function signerPourTest(corps: string, secret: string, t = Math.floor(Date.now() / 1000)) {
  const encodeur = new TextEncoder();
  const cle = await crypto.subtle.importKey("raw", encodeur.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `t=${t},v1=${hex(await crypto.subtle.sign("HMAC", cle, encodeur.encode(`${t}.${corps}`)))}`;
}

/* ------------------------------------------------------------------ */
/* Base de données (fonctions SQL appelées avec la clé de service)     */
/* ------------------------------------------------------------------ */

export type Base = { rpc<T = unknown>(nom: string, params?: Record<string, unknown>): Promise<T> };

export class ErreurBase extends Error {}

/** Adapte un client Supabase : rpc() renvoie les données ou lève l'erreur. */
export function adaptateurBase(client: {
  rpc(nom: string, params?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}): Base {
  return {
    async rpc<T>(nom: string, params?: Record<string, unknown>) {
      const { data, error } = await client.rpc(nom, params);
      if (error) throw new ErreurBase(error.message);
      return data as T;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Ouvrir la page de paiement                                          */
/* ------------------------------------------------------------------ */

export type Config = {
  /** Adresse du site en production (SITE_URL). */
  site: string;
  /** Clé de test (sk_test_… ou rk_test_…) : localhost est accepté comme adresse de retour. */
  cleTest: boolean;
  /** En test : chaque nouveau client Stripe reçoit une horloge de test, pour simuler les renouvellements. */
  horlogesTest?: boolean;
};

export type Dependances = { base: Base; stripe: ClientStripe; config: Config; maintenant?: () => Date };

export class ErreurPaiement extends Error {
  readonly code: string;
  readonly statut: number;
  constructor(code: string, statut = 400) {
    super(code);
    this.code = code;
    this.statut = statut;
  }
}

type CommandeAPayer = {
  id: string;
  pro_id: string;
  formule: "essentiel" | "signature";
  periode: "mensuel" | "annuel";
  prix_base_centimes: number;
  premier_montant: number;
  offre_libelle: string | null;
  code_promo: string | null;
  client: string | null;
  session_precedente: string | null;
  email: string | null;
  nom: string | null;
  differe_jusqua: string | null;
};

const NOMS = { essentiel: "Essentiel", signature: "Signature" } as const;
/** Produits Stripe à identifiant fixe : un seul produit par formule, quel que soit le nombre de commandes. */
export const produitStripe = (formule: "essentiel" | "signature") => `prestia_${formule}`;

/** Adresse de retour : le site déclaré, ou localhost en mode test (développement). */
export function siteDeRetour(origine: unknown, config: Config): string {
  const site = config.site.replace(/\/$/, "");
  if (typeof origine !== "string") return site;
  const o = origine.replace(/\/$/, "");
  if (o === site) return o;
  if (config.cleTest && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?$/.test(o)) return o;
  return site;
}

/** Libellé de la réduction affiché sur la page de paiement et la facture (40 caractères au plus chez Stripe). */
export function libelleReduction(c: Pick<CommandeAPayer, "offre_libelle" | "code_promo">) {
  const libelle = c.offre_libelle?.trim() || (c.code_promo ? `Code ${c.code_promo}` : "Réduction");
  return libelle.length > 40 ? `${libelle.slice(0, 39)}…` : libelle;
}

async function assurerProduit(stripe: ClientStripe, formule: "essentiel" | "signature") {
  try {
    await stripe.requete("POST", "/products", { id: produitStripe(formule), name: `Prestia ${NOMS[formule]}`, metadata: { formule } });
  } catch (e) {
    // Le produit existe déjà (identifiant fixe) : c'est le cas normal après la première commande.
    if (!(e instanceof ErreurStripe && e.code === "resource_already_exists")) throw e;
  }
}

async function assurerClient(c: CommandeAPayer, { base, stripe, config, maintenant }: Dependances) {
  if (c.client) return c.client;
  let horloge: string | undefined;
  if (config.cleTest && config.horlogesTest) {
    const h = await stripe.requete<{ id: string }>("POST", "/test_helpers/test_clocks", {
      frozen_time: Math.floor((maintenant?.() ?? new Date()).getTime() / 1000),
      name: `Prestia ${c.email ?? c.pro_id}`.slice(0, 300),
    });
    horloge = h.id;
  }
  const client = await stripe.requete<{ id: string }>(
    "POST",
    "/customers",
    {
      email: c.email ?? undefined,
      name: c.nom ?? undefined,
      preferred_locales: ["fr"],
      metadata: { pro_id: c.pro_id },
      test_clock: horloge,
    },
    { idempotence: `client-${c.pro_id}` },
  );
  await base.rpc("stripe_noter_client", { p_pro: c.pro_id, p_client: client.id });
  return client.id;
}

/** Ouvre une page de paiement Stripe (Checkout, abonnement) pour une commande en attente du pro connecté. */
export async function demarrerPaiement(
  { userId, commandeId, origine }: { userId: string; commandeId: string; origine?: unknown },
  deps: Dependances,
): Promise<{ url: string }> {
  const { base, stripe, config } = deps;
  let c: CommandeAPayer;
  try {
    c = await base.rpc<CommandeAPayer>("stripe_commande_a_payer", { p_commande: commandeId, p_user: userId });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    for (const code of ["commande_introuvable", "commande_deja_traitee", "deja_abonne"]) {
      if (message.includes(code)) throw new ErreurPaiement(code, code === "commande_introuvable" ? 404 : 409);
    }
    throw e;
  }

  const client = await assurerClient(c, deps);
  await assurerProduit(stripe, c.formule);

  // Une seule page de paiement ouverte par commande : l'ancienne est fermée (pas de double paiement).
  if (c.session_precedente) {
    await stripe.requete("POST", `/checkout/sessions/${c.session_precedente}/expire`).catch(() => undefined);
  }

  const site = siteDeRetour(origine, config);
  const differe = c.differe_jusqua ? Math.floor(new Date(c.differe_jusqua).getTime() / 1000) : null;
  const reduction = differe ? 0 : c.prix_base_centimes - c.premier_montant;

  let coupon: string | undefined;
  if (reduction > 0) {
    const bon = await stripe.requete<{ id: string }>("POST", "/coupons", {
      amount_off: reduction,
      currency: "eur",
      duration: "once",
      max_redemptions: 1,
      name: libelleReduction(c),
      metadata: { commande_id: c.id },
    });
    coupon = bon.id;
  }

  const session = await stripe.requete<{ id: string; url: string }>("POST", "/checkout/sessions", {
    mode: "subscription",
    customer: client,
    client_reference_id: c.id,
    locale: "fr",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          product: produitStripe(c.formule),
          unit_amount: c.prix_base_centimes,
          recurring: { interval: c.periode === "annuel" ? "year" : "month" },
        },
      },
    ],
    discounts: coupon ? [{ coupon }] : undefined,
    subscription_data: {
      metadata: { commande_id: c.id, pro_id: c.pro_id, formule: c.formule, periode: c.periode },
      trial_end: differe ?? undefined,
    },
    metadata: { commande_id: c.id },
    success_url: `${site}/espace/abonnement/paiement/retour?commande=${c.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/espace/abonnement/paiement?formule=${c.formule}&periode=${c.periode}&interrompu=1`,
  });

  await base.rpc("stripe_noter_session", { p_commande: c.id, p_session: session.id, p_differe: c.differe_jusqua });
  return { url: session.url };
}

/** Ouvre l'espace de gestion Stripe (carte, factures, arrêt de l'abonnement). */
export async function ouvrirGestion({ userId, origine }: { userId: string; origine?: unknown }, { base, stripe, config }: Dependances) {
  const client = await base.rpc<string | null>("stripe_client_de", { p_user: userId });
  if (!client) throw new ErreurPaiement("aucun_abonnement", 404);
  const session = await stripe.requete<{ url: string }>("POST", "/billing_portal/sessions", {
    customer: client,
    locale: "fr",
    return_url: `${siteDeRetour(origine, config)}/espace/abonnement`,
  });
  return { url: session.url };
}

/* ------------------------------------------------------------------ */
/* Webhook                                                             */
/* ------------------------------------------------------------------ */

export type EvenementStripe = { id: string; type: string; data: { object: Record<string, unknown> } };

type Facture = {
  id: string;
  status?: string;
  billing_reason?: string;
  customer?: string;
  currency?: string;
  amount_paid?: number;
  hosted_invoice_url?: string | null;
  invoice_pdf?: string | null;
  subscription?: string | { id: string } | null;
  subscription_details?: { metadata?: Record<string, string> } | null;
  parent?: { subscription_details?: { subscription?: string | { id: string }; metadata?: Record<string, string> } | null } | null;
  lines?: { data?: Array<{ period?: { start?: number; end?: number } }> };
};

const RAISONS_SUIVIES = ["subscription_create", "subscription_cycle"];
const idDe = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "id" in v ? String((v as { id: unknown }).id) : null);
const date = (secondes?: number) => (secondes ? new Date(secondes * 1000).toISOString() : null);

/** Abonnement d'une facture, avant et après la version « basil » de l'API (parent.subscription_details). */
export function abonnementDeFacture(f: Facture): string | null {
  return idDe(f.parent?.subscription_details?.subscription) ?? idDe(f.subscription);
}

/** Période payée par la facture : du plus ancien début au plus lointain fin de ses lignes. */
export function periodeDeFacture(f: Facture): { debut: string | null; fin: string | null } {
  const periodes = (f.lines?.data ?? []).map((l) => l.period).filter((p): p is { start?: number; end?: number } => !!p);
  const debuts = periodes.map((p) => p.start ?? 0).filter(Boolean);
  const fins = periodes.map((p) => p.end ?? 0).filter(Boolean);
  return { debut: date(debuts.length ? Math.min(...debuts) : undefined), fin: date(fins.length ? Math.max(...fins) : undefined) };
}

async function commandeDeFacture(f: Facture, { base, stripe }: Pick<Dependances, "base" | "stripe">): Promise<string | null> {
  const meta = f.parent?.subscription_details?.metadata ?? f.subscription_details?.metadata;
  if (meta?.commande_id) return meta.commande_id;
  const abonnement = abonnementDeFacture(f);
  if (!abonnement) return null;
  const connue = await base.rpc<string | null>("stripe_commande_de_abonnement", { p_abonnement: abonnement });
  if (connue) return connue;
  const s = await stripe.requete<{ metadata?: Record<string, string> }>("GET", `/subscriptions/${abonnement}`);
  return s.metadata?.commande_id ?? null;
}

/**
 * Traite un événement Stripe. Chaque étape est rejouable sans effet en double :
 * Stripe renvoie un événement tant qu'il n'a pas reçu de réponse 2xx.
 */
export async function traiterEvenement(evt: EvenementStripe, deps: Pick<Dependances, "base" | "stripe">): Promise<string> {
  const { base, stripe } = deps;
  const objet = evt.data?.object ?? {};
  let bilan = "ignoré";

  switch (evt.type) {
    case "checkout.session.completed": {
      const s = objet as { id: string; mode?: string; customer?: unknown; subscription?: unknown; client_reference_id?: string; metadata?: Record<string, string> };
      const commande = s.metadata?.commande_id ?? s.client_reference_id;
      if (s.mode !== "subscription" || !commande) break;
      const r = await base.rpc<{ remplaces: string[]; differe: boolean }>("stripe_session_terminee", {
        p_commande: commande,
        p_session: s.id,
        p_client: idDe(s.customer),
        p_abonnement: idDe(s.subscription),
      });
      for (const ancien of r?.remplaces ?? []) {
        try {
          if (r.differe) {
            // Le nouvel abonnement attend la fin de la période payée : l'ancien s'arrête à cette date.
            await stripe.requete("POST", `/subscriptions/${ancien}`, { cancel_at_period_end: true }, { idempotence: `arret-${ancien}` });
          } else {
            // Changement de formule : arrêt immédiat, le temps non utilisé est déduit des prochains prélèvements.
            await stripe.requete("DELETE", `/subscriptions/${ancien}`, { prorate: true });
          }
        } catch (e) {
          if (!(e instanceof ErreurStripe && (e.statut === 404 || e.code === "resource_missing"))) throw e;
        }
      }
      bilan = `commande ${commande} réglée`;
      break;
    }

    case "invoice.created": {
      const f = objet as Facture;
      if (!RAISONS_SUIVIES.includes(f.billing_reason ?? "")) break;
      const commande = await commandeDeFacture(f, deps);
      if (!commande) break;
      const r = await base.rpc<{ cycle: number; remise: number; libelle: string }>("stripe_facture_creee", {
        p_commande: commande,
        p_facture: f.id,
        p_raison: f.billing_reason,
      });
      // Le premier paiement a déjà sa réduction (page de paiement) ; les suivants la reçoivent ici, tant que la facture est un brouillon.
      if (f.billing_reason === "subscription_cycle" && r.remise > 0 && f.status === "draft") {
        await stripe.requete(
          "POST",
          "/invoiceitems",
          { customer: idDe(f.customer), invoice: f.id, amount: -r.remise, currency: f.currency ?? "eur", description: r.libelle },
          { idempotence: `remise-${f.id}` },
        );
        bilan = `facture ${f.id} : paiement n° ${r.cycle}, ${r.remise} centimes retirés`;
      } else {
        bilan = `facture ${f.id} : paiement n° ${r.cycle}`;
      }
      break;
    }

    case "invoice.paid": {
      const f = objet as Facture;
      if (!RAISONS_SUIVIES.includes(f.billing_reason ?? "")) break;
      const commande = await commandeDeFacture(f, deps);
      if (!commande) break;
      const { debut, fin } = periodeDeFacture(f);
      await base.rpc("stripe_facture_payee", {
        p_commande: commande,
        p_facture: f.id,
        p_raison: f.billing_reason,
        p_montant: f.amount_paid ?? 0,
        p_debut: debut,
        p_fin: fin,
        p_url: f.hosted_invoice_url ?? null,
        p_pdf: f.invoice_pdf ?? null,
        p_abonnement: abonnementDeFacture(f),
        p_client: idDe(f.customer),
      });
      bilan = `facture ${f.id} payée`;
      break;
    }

    case "invoice.payment_failed": {
      const f = objet as Facture;
      if (!RAISONS_SUIVIES.includes(f.billing_reason ?? "")) break;
      const commande = await commandeDeFacture(f, deps);
      if (!commande) break;
      await base.rpc("stripe_facture_echouee", { p_commande: commande, p_facture: f.id, p_raison: f.billing_reason });
      bilan = `facture ${f.id} en échec`;
      break;
    }

    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const a = objet as { id: string; status?: string; cancel_at_period_end?: boolean; cancel_at?: number | null };
      await base.rpc("stripe_abonnement_maj", {
        p_abonnement: a.id,
        p_statut: evt.type === "customer.subscription.deleted" ? "canceled" : (a.status ?? "active"),
        p_arret_prevu: evt.type !== "customer.subscription.deleted" && (!!a.cancel_at_period_end || !!a.cancel_at),
      });
      bilan = `abonnement ${a.id} : ${evt.type === "customer.subscription.deleted" ? "terminé" : (a.status ?? "mis à jour")}`;
      break;
    }
  }

  await base.rpc("stripe_evenement_nouveau", { p_id: evt.id, p_type: evt.type });
  return bilan;
}

/* ------------------------------------------------------------------ */
/* Réponses HTTP des deux fonctions                                    */
/* ------------------------------------------------------------------ */

export const ENTETES_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...ENTETES_CORS, "Content-Type": "application/json" } });

/** Fonction « paiement-stripe » : { action: "payer", commande_id } ou { action: "gerer" }. */
export async function repondrePaiement(
  req: Request,
  {
    utilisateur,
    deps,
  }: {
    utilisateur: (jeton: string) => Promise<string | null>;
    deps: Dependances | null;
  },
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: ENTETES_CORS });
  if (req.method !== "POST") return json({ erreur: "methode" }, 405);
  if (!deps) return json({ erreur: "stripe_indisponible" }, 503);

  const jeton = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const userId = jeton ? await utilisateur(jeton).catch(() => null) : null;
  if (!userId) return json({ erreur: "non_connecte" }, 401);

  const corps = (await req.json().catch(() => ({}))) as { action?: string; commande_id?: string; origine?: string };
  try {
    if (corps.action === "payer") {
      if (!corps.commande_id) return json({ erreur: "commande_introuvable" }, 404);
      return json(await demarrerPaiement({ userId, commandeId: corps.commande_id, origine: corps.origine }, deps));
    }
    if (corps.action === "gerer") return json(await ouvrirGestion({ userId, origine: corps.origine }, deps));
    return json({ erreur: "action" }, 400);
  } catch (e) {
    if (e instanceof ErreurPaiement) return json({ erreur: e.code }, e.statut);
    console.error("paiement-stripe :", e);
    return json({ erreur: e instanceof ErreurStripe ? "stripe" : "interne" }, 502);
  }
}

/** Fonction « stripe-webhook » : vérifie la signature, traite l'événement, répond 200 (sinon Stripe réessaie). */
export async function repondreWebhook(
  req: Request,
  { secret, deps, maintenant }: { secret: string; deps: Pick<Dependances, "base" | "stripe"> | null; maintenant?: number },
): Promise<Response> {
  if (req.method !== "POST") return new Response("Méthode non permise", { status: 405 });
  const corps = await req.text();
  if (!(await verifierSignature(corps, req.headers.get("stripe-signature"), secret, maintenant))) {
    return new Response("Signature invalide", { status: 400 });
  }
  if (!deps) return new Response("Stripe non configuré", { status: 503 });
  let evt: EvenementStripe;
  try {
    evt = JSON.parse(corps) as EvenementStripe;
  } catch {
    return new Response("Corps illisible", { status: 400 });
  }
  try {
    const bilan = await traiterEvenement(evt, deps);
    console.log(`stripe-webhook ${evt.type} (${evt.id}) : ${bilan}`);
    return Response.json({ recu: true, bilan });
  } catch (e) {
    console.error(`stripe-webhook ${evt.type} (${evt.id}) :`, e);
    return Response.json({ erreur: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
