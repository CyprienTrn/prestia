import { GRILLE_DE_BASE, type GrilleTarifs, type OffrePrix, type Periode } from "@/lib/abonnement";
import type { Formule } from "@/lib/pageSignature";
import { MOTIFS_CODE, type Apercu, type CodeEvalue, type Commande, type MotifCode } from "@/lib/paiement";
import { supabase } from "@/lib/supabase";

/**
 * Commandes d'abonnement. Le prix, la remise et l'activation sont décidés par la base.
 *
 * Paiement en ligne (Stripe) :
 *   1. creerCommande enregistre la commande au prix calculé par la base ;
 *   2. payerEnLigne demande à la fonction « paiement-stripe » une page de paiement Stripe pour cette commande,
 *      et y envoie le navigateur ;
 *   3. le webhook « stripe-webhook » active la formule, puis suit chaque renouvellement ;
 *   4. gererAbonnement ouvre l'espace de gestion de Stripe (carte, factures, arrêt).
 * Voir docs/paiement-stripe.md.
 */

export class ErreurPaiement extends Error {}

/** Le paiement en ligne n'est pas (encore) configuré : la commande reste enregistrée, l'équipe s'en occupe. */
export class PaiementIndisponible extends ErreurPaiement {}

const MESSAGES: Record<string, string> = {
  pro_introuvable: "Votre fiche professionnelle est introuvable.",
  choix_invalide: "Choisissez une formule et une facturation.",
  commande_introuvable: "Cette commande n'existe plus.",
  commande_annulee: "Cette commande a été annulée.",
};

function erreur(e: { message: string; code?: string }) {
  const motif = e.message.match(/code_([a-z_]+)/)?.[1] as MotifCode | undefined;
  if (motif && motif in MOTIFS_CODE) return new ErreurPaiement(MOTIFS_CODE[motif]);
  if (e.message.includes("trop_essais")) return new ErreurPaiement(MOTIFS_CODE.trop_essais);
  const cle = Object.keys(MESSAGES).find((c) => e.message.includes(c));
  if (cle) return new ErreurPaiement(MESSAGES[cle]);
  if (e.code === "42883" || e.code === "PGRST202" || /apercu_commande|creer_commande|commandes/.test(e.message)) {
    return new ErreurPaiement("La base n'est pas encore prête : exécutez la migration du paiement.");
  }
  return new ErreurPaiement("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

type Brut = Record<string, unknown>;

function lireCode(v: unknown): CodeEvalue | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Brut;
  if (c.valide === true) {
    return {
      valide: true,
      code: String(c.code),
      libelle: String(c.libelle ?? ""),
      type: c.type === "montant" ? "montant" : "pourcentage",
      valeur: Number(c.valeur),
      cycles: Number(c.cycles ?? 1),
      fin: String(c.fin ?? ""),
      remiseCentimes: Number(c.remise_centimes ?? 0),
    };
  }
  return { valide: false, code: String(c.code ?? ""), motif: (String(c.motif) in MOTIFS_CODE ? c.motif : "inconnu") as MotifCode };
}

function lireOffre(v: unknown): OffrePrix | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Brut;
  return { libelle: String(o.libelle ?? ""), fin: String(o.fin ?? ""), cycles: o.cycles == null ? null : Number(o.cycles) };
}

export const CLE_OFFRES = ["offres-abonnement"] as const;

/** Prix du moment des quatre combinaisons ; sans la migration des offres, les prix de base. */
export async function offresAbonnement(): Promise<GrilleTarifs> {
  const { data, error } = await supabase.rpc("offres_abonnement_publiques");
  if (error || !Array.isArray(data)) return GRILLE_DE_BASE;
  const grille: GrilleTarifs = structuredClone(GRILLE_DE_BASE);
  for (const ligne of data as Brut[]) {
    const formule = ligne.formule === "signature" ? "signature" : ligne.formule === "essentiel" ? "essentiel" : null;
    const periode = ligne.periode === "annuel" ? "annuel" : ligne.periode === "mensuel" ? "mensuel" : null;
    if (!formule || !periode) continue;
    grille[formule][periode] = {
      baseCentimes: Number(ligne.prix_base_centimes),
      prixCentimes: Number(ligne.prix_centimes),
      offre: lireOffre(ligne.offre),
    };
  }
  return grille;
}

export function lireCommande(v: unknown): Commande | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Brut;
  return {
    id: String(c.id),
    formule: c.formule === "signature" ? "signature" : "essentiel",
    periode: c.periode === "annuel" ? "annuel" : "mensuel",
    prixBaseCentimes: Number(c.prix_base_centimes ?? c.prix_centimes),
    offreLibelle: (c.offre_libelle as string | null) ?? null,
    cyclesOffre: c.cycles_offre == null ? null : Number(c.cycles_offre),
    prixCentimes: Number(c.prix_centimes),
    remiseCentimes: Number(c.remise_centimes ?? 0),
    totalCentimes: Number(c.total_centimes),
    cyclesRemise: Number(c.cycles_remise ?? 0),
    codePromo: (c.code_promo as string | null) ?? null,
    statut: c.statut === "payee" ? "payee" : c.statut === "annulee" ? "annulee" : "en_attente",
    fournisseur: String(c.fournisseur ?? "manuel"),
    createdAt: String(c.created_at ?? ""),
    payeeAt: (c.payee_at as string | null) ?? null,
    jusqua: (c.jusqua as string | null) ?? null,
  };
}

export const cleApercu = (formule: Formule, periode: Periode, code: string | null) => ["apercu-commande", formule, periode, code] as const;

/** Récapitulatif calculé par la base, avec l'évaluation du code s'il y en a un. */
export async function apercuCommande(formule: Formule, periode: Periode, code?: string | null): Promise<Apercu> {
  const { data, error } = await supabase.rpc("apercu_commande", { p_formule: formule, p_periode: periode, p_code: code || null });
  if (error) throw erreur(error);
  const d = (data ?? {}) as Brut;
  return {
    formule,
    periode,
    prixBaseCentimes: Number(d.prix_base_centimes ?? d.prix_centimes),
    offre: lireOffre(d.offre),
    prixCentimes: Number(d.prix_centimes),
    remiseCentimes: Number(d.remise_centimes ?? 0),
    totalCentimes: Number(d.total_centimes),
    code: lireCode(d.code),
  };
}

export async function creerCommande(choix: { formule: Formule; periode: Periode; code: string | null; nomFacture: string }): Promise<Commande> {
  const { data, error } = await supabase.rpc("creer_commande", {
    p_formule: choix.formule,
    p_periode: choix.periode,
    p_code: choix.code || null,
    p_nom_facture: choix.nomFacture,
  });
  if (error) throw erreur(error);
  const commande = lireCommande(data);
  if (!commande) throw new ErreurPaiement("La commande n'a pas pu être enregistrée.");
  return commande;
}

export async function annulerCommande(id: string) {
  const { error } = await supabase.rpc("annuler_commande", { p_commande: id });
  if (error) throw erreur(error);
}

/* ------------------------------------------------------------------ */
/* Paiement en ligne (Stripe)                                          */
/* ------------------------------------------------------------------ */

/** Navigation vers Stripe : remplaçable dans les tests. */
export const navigation = {
  aller(url: string) {
    window.location.assign(url);
  },
};

const MESSAGES_FONCTION: Record<string, string> = {
  deja_abonne: "Cet abonnement est déjà en cours : gérez-le depuis la page Abonnement.",
  commande_deja_traitee: "Cette commande est déjà réglée.",
  commande_introuvable: "Cette commande n'existe plus. Recommencez depuis le choix de la formule.",
  non_connecte: "Votre session a expiré : reconnectez-vous, puis réessayez.",
  aucun_abonnement: "Aucun abonnement à gérer pour le moment.",
  stripe: "Le service de paiement n'a pas répondu. Réessayez dans un instant.",
};

async function appelerPaiement(corps: Record<string, unknown>): Promise<string> {
  const { data, error } = await supabase.functions.invoke("paiement-stripe", {
    body: { ...corps, origine: window.location.origin },
  });
  if (error) {
    const reponse = (error as { context?: Response }).context;
    let code: string | undefined;
    if (reponse && typeof reponse.clone === "function") {
      code = await reponse
        .clone()
        .json()
        .then((j: { erreur?: string }) => j.erreur)
        .catch(() => undefined);
    }
    const statut = reponse?.status;
    // Fonction absente (pas encore déployée) ou Stripe non configuré.
    if (code === "stripe_indisponible" || (statut === 404 && !code)) {
      throw new PaiementIndisponible("Le paiement en ligne n'est pas encore ouvert.");
    }
    if (code && MESSAGES_FONCTION[code]) throw new ErreurPaiement(MESSAGES_FONCTION[code]);
    throw new ErreurPaiement("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
  }
  const url = (data as { url?: unknown } | null)?.url;
  if (typeof url !== "string" || !/^https:\/\//.test(url)) throw new ErreurPaiement(MESSAGES_FONCTION.stripe);
  return url;
}

/** Ouvre la page de paiement Stripe d'une commande en attente. */
export async function payerEnLigne(commandeId: string) {
  navigation.aller(await appelerPaiement({ action: "payer", commande_id: commandeId }));
}

/** Ouvre l'espace de gestion Stripe : carte, factures, arrêt de l'abonnement. */
export async function gererAbonnement() {
  navigation.aller(await appelerPaiement({ action: "gerer" }));
}

export type EtatCommande = {
  statut: "en_attente" | "payee" | "annulee";
  formule: Formule;
  periode: Periode;
  active: boolean;
  jusqua: string | null;
  debutDiffere: string | null;
};

export async function etatCommande(id: string): Promise<EtatCommande | null> {
  const { data, error } = await supabase.rpc("etat_commande", { p_commande: id });
  if (error) throw erreur(error);
  if (!data) return null;
  const v = data as Brut;
  return {
    statut: v.statut === "payee" ? "payee" : v.statut === "annulee" ? "annulee" : "en_attente",
    formule: v.formule === "signature" ? "signature" : "essentiel",
    periode: v.periode === "annuel" ? "annuel" : "mensuel",
    active: v.active === true,
    jusqua: typeof v.jusqua === "string" ? v.jusqua : null,
    debutDiffere: typeof v.debut_differe === "string" ? v.debut_differe : null,
  };
}

export type AbonnementStripe = {
  actif: boolean;
  /** Un client Stripe existe : l'espace de gestion (factures) est accessible. */
  gerable: boolean;
  formule: Formule | null;
  periode: Periode | null;
  statut: string | null;
  arretPrevu: boolean;
  echeance: string | null;
  prochainMontant: number | null;
  paiementEnEchec: boolean;
};

export const CLE_ABONNEMENT_STRIPE = ["abonnement-stripe"] as const;

export async function monAbonnementStripe(): Promise<AbonnementStripe | null> {
  const { data, error } = await supabase.rpc("mon_abonnement_stripe");
  if (error) {
    // Base sans la migration Stripe : pas d'abonnement en ligne à afficher.
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) return null;
    throw erreur(error);
  }
  if (!data) return null;
  const v = data as Brut;
  return {
    actif: v.actif === true,
    gerable: v.gerable === true,
    formule: v.formule === "signature" || v.formule === "essentiel" ? v.formule : null,
    periode: v.periode === "annuel" || v.periode === "mensuel" ? v.periode : null,
    statut: typeof v.statut === "string" ? v.statut : null,
    arretPrevu: v.arret_prevu === true,
    echeance: typeof v.echeance === "string" ? v.echeance : null,
    prochainMontant: typeof v.prochain_montant === "number" ? v.prochain_montant : null,
    paiementEnEchec: v.paiement_en_echec === true,
  };
}
