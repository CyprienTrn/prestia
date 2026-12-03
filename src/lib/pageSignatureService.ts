import { supabase } from "@/lib/supabase";
import type { Periode } from "@/lib/abonnement";
import { lireConfig, type ConfigSignature, type ContextePage, type Formule } from "@/lib/pageSignature";
import type { Commande } from "@/lib/paiement";
import { lireCommande } from "@/lib/paiementService";

export class ErreurSignature extends Error {}

const MESSAGES: Record<string, string> = {
  formule_signature_requise: "La publication est réservée à la formule Signature.",
  brouillon_introuvable: "Enregistrez d'abord votre page avant de la publier.",
  formule_deja_active: "La formule Signature est déjà active sur votre compte.",
  pro_introuvable: "Votre fiche professionnelle est introuvable.",
  periode_invalide: "Choisissez une facturation mensuelle ou annuelle.",
};

function erreur(e: { message: string; code?: string }) {
  const cle = Object.keys(MESSAGES).find((c) => e.message.includes(c));
  if (cle) return new ErreurSignature(MESSAGES[cle]);
  if (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || /pages_signature|abonnements|ma_formule/.test(e.message)) {
    return new ErreurSignature("La base n'est pas encore prête : exécutez la migration de la page Signature.");
  }
  return new ErreurSignature("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

/** Demande d'activation pas encore traitée. */
export type DemandeEnAttente = { formule: Formule; periode: Periode; le: string };
export type MaFormule = {
  formule: Formule;
  jusqua: string | null;
  demande: DemandeEnAttente | null;
  /** Commande en attente de paiement. */
  commande: Commande | null;
  /** Le pro a déjà payé un abonnement. */
  dejaPaye: boolean;
};

/** Clé du cache de la formule du pro connecté. */
export const CLE_FORMULE = ["ma-formule"] as const;

/** Formule du pro connecté (Essentiel si rien n'est enregistré), et sa demande en attente. */
export async function maFormule(): Promise<MaFormule> {
  const { data, error } = await supabase.rpc("ma_formule");
  if (error) throw erreur(error);
  const d = (data ?? {}) as {
    formule?: string;
    jusqua?: string | null;
    demande?: { formule?: string; periode?: string; le?: string } | null;
    commande?: unknown;
    deja_paye?: boolean;
  };
  const demande =
    d.demande && d.demande.formule === "signature" && typeof d.demande.le === "string"
      ? { formule: "signature" as const, periode: d.demande.periode === "annuel" ? ("annuel" as const) : ("mensuel" as const), le: d.demande.le }
      : null;
  return {
    formule: d.formule === "signature" ? "signature" : "essentiel",
    jusqua: d.jusqua ?? null,
    demande,
    commande: lireCommande(d.commande),
    dejaPaye: !!d.deja_paye,
  };
}

export type EtatPageSignature = {
  brouillon: ConfigSignature;
  /** Version en ligne (null : la page publique est en mode simple). */
  publie: ConfigSignature | null;
  publieAt: string | null;
  /** Aucun brouillon encore enregistré. */
  nouveau: boolean;
};

export async function getPageSignature(proId: string, page: ContextePage): Promise<EtatPageSignature> {
  const { data, error } = await supabase
    .from("pages_signature")
    .select("brouillon, publie, publie_at")
    .eq("pro_id", proId)
    .maybeSingle();
  if (error) throw erreur(error);
  const ligne = data as { brouillon: unknown; publie: unknown; publie_at: string | null } | null;
  return {
    brouillon: lireConfig(ligne?.brouillon, page),
    publie: ligne?.publie ? lireConfig(ligne.publie, page) : null,
    publieAt: ligne?.publie_at ?? null,
    nouveau: !ligne,
  };
}

export async function enregistrerBrouillon(proId: string, brouillon: ConfigSignature) {
  const { error } = await supabase
    .from("pages_signature")
    .upsert({ pro_id: proId, brouillon, maj_at: new Date().toISOString() }, { onConflict: "pro_id" });
  if (error) throw erreur(error);
}

/** Publie le brouillon enregistré. Renvoie la date de publication. */
export async function publierPage(): Promise<string> {
  const { data, error } = await supabase.rpc("publier_page_signature");
  if (error) throw erreur(error);
  return String(data);
}

/** La page publique repasse en mode simple (la configuration reste dans le brouillon). */
export async function retirerPublication() {
  const { error } = await supabase.rpc("retirer_page_signature");
  if (error) throw erreur(error);
}

/** Demande d'activation de Signature. Renvoie la date de la demande (celle du jour si elle existait déjà). */
export async function demanderSignature(message: string, periode: Periode = "mensuel"): Promise<string> {
  const { data, error } = await supabase.rpc("demander_formule", { p_formule: "signature", p_message: message, p_periode: periode });
  if (error) throw erreur(error);
  return String(data);
}

/** Version publiée pour les visiteurs, ou null (mode simple, formule échue, migration absente…). */
export async function pageSignaturePublique(proId: string, page: ContextePage): Promise<ConfigSignature | null> {
  const { data, error } = await supabase.rpc("page_signature_publique", { p_pro_id: proId });
  if (error || !data) return null;
  return lireConfig(data, page);
}
