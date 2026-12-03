import { supabase } from "@/lib/supabase";
import type { StatutDemande, Theme, TypeDemande } from "@/lib/support";

/** Demandes au support (« Aide et contact »). La base vérifie tout : adresse, longueurs, limites. */

export class ErreurSupport extends Error {}

const MESSAGES: Record<string, string> = {
  email_invalide: "Indiquez une adresse e-mail valide pour recevoir la réponse.",
  sujet_invalide: "Résumez votre demande en 3 à 120 caractères.",
  message_trop_court: "Donnez-nous un peu plus de détails.",
  message_trop_long: "Votre message dépasse 4000 caractères : raccourcissez-le un peu.",
  trop_de_demandes: "Vous nous avez déjà beaucoup écrit cette heure-ci. Réessayez un peu plus tard, ou écrivez-nous par e-mail.",
  demande_introuvable: "Cette demande est introuvable.",
  demande_refusee: "Votre demande n'a pas pu être envoyée.",
  type_invalide: "Choisissez le type de demande.",
  theme_invalide: "Choisissez un thème.",
};

function erreur(e: { message: string; code?: string }) {
  const cle = Object.keys(MESSAGES).find((c) => e.message.includes(c));
  if (cle) return new ErreurSupport(MESSAGES[cle]);
  if (e.code === "PGRST202" || /could not find the function/i.test(e.message)) {
    return new ErreurSupport("Le support n'est pas encore ouvert : exécutez la migration du support.");
  }
  return new ErreurSupport("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

export type Coordonnees = { email: string; delai: string };
export const CLE_COORDONNEES = ["support-coordonnees"] as const;
export const COORDONNEES_PAR_DEFAUT: Coordonnees = { email: "support@prestia.fr", delai: "sous 2 jours ouvrés" };

export async function coordonneesSupport(): Promise<Coordonnees> {
  const { data, error } = await supabase.rpc("support_coordonnees");
  if (error || !data) return COORDONNEES_PAR_DEFAUT;
  const v = data as Record<string, unknown>;
  return {
    email: typeof v.email === "string" && v.email ? v.email : COORDONNEES_PAR_DEFAUT.email,
    delai: typeof v.delai === "string" && v.delai ? v.delai : COORDONNEES_PAR_DEFAUT.delai,
  };
}

export type NouvelleDemande = {
  type: TypeDemande;
  theme: Theme;
  sujet: string;
  message: string;
  email?: string;
  nom?: string;
  page?: string;
  /** Champ invisible : rempli seulement par les robots. */
  piege?: string;
};

export async function envoyerDemande(d: NouvelleDemande): Promise<{ id: string; numero: number; email: string }> {
  const { data, error } = await supabase.rpc("support_envoyer", {
    p_type: d.type,
    p_theme: d.theme,
    p_sujet: d.sujet.trim(),
    p_message: d.message.trim(),
    p_email: d.email?.trim() || null,
    p_nom: d.nom?.trim() || null,
    p_page: d.page?.trim() || null,
    p_navigateur: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 300) : null,
    p_piege: d.piege || null,
  });
  if (error) throw erreur(error);
  const v = (data ?? {}) as Record<string, unknown>;
  return { id: String(v.id ?? ""), numero: Number(v.numero ?? 0), email: String(v.email ?? d.email ?? "") };
}

export type ResumeDemande = {
  id: string;
  numero: number;
  type: TypeDemande;
  theme: Theme;
  sujet: string;
  statut: StatutDemande;
  creeLe: string;
  majLe: string;
  reponses: number;
  nonLue: boolean;
};

const statutDe = (v: unknown): StatutDemande => (v === "en_cours" || v === "repondue" || v === "resolue" ? v : "nouvelle");
const typeDe = (v: unknown): TypeDemande => (v === "probleme" || v === "idee" ? v : "question");

export const CLE_MES_DEMANDES = ["mes-demandes-support"] as const;

export async function mesDemandes(): Promise<ResumeDemande[]> {
  const { data, error } = await supabase.rpc("mes_demandes_support");
  if (error) throw erreur(error);
  return ((data ?? []) as Array<Record<string, unknown>>).map((v) => ({
    id: String(v.id),
    numero: Number(v.numero),
    type: typeDe(v.type),
    theme: (String(v.theme ?? "autre") as Theme) || "autre",
    sujet: String(v.sujet ?? ""),
    statut: statutDe(v.statut),
    creeLe: String(v.created_at ?? ""),
    majLe: String(v.maj_at ?? v.created_at ?? ""),
    reponses: Number(v.reponses ?? 0),
    nonLue: v.non_lue === true,
  }));
}

export type MessageDemande = { auteur: "demandeur" | "equipe"; contenu: string; le: string };

export type Demande = {
  id: string;
  numero: number;
  type: TypeDemande;
  theme: Theme;
  sujet: string;
  message: string;
  page: string | null;
  statut: StatutDemande;
  creeLe: string;
  delai: string | null;
  messages: MessageDemande[];
};

export const cleDemande = (id: string) => ["demande-support", id] as const;

export async function lireDemande(id: string): Promise<Demande | null> {
  const { data, error } = await supabase.rpc("demande_support", { p_id: id });
  if (error) throw erreur(error);
  if (!data) return null;
  const v = data as Record<string, unknown>;
  return {
    id: String(v.id),
    numero: Number(v.numero),
    type: typeDe(v.type),
    theme: (String(v.theme ?? "autre") as Theme) || "autre",
    sujet: String(v.sujet ?? ""),
    message: String(v.message ?? ""),
    page: typeof v.page === "string" ? v.page : null,
    statut: statutDe(v.statut),
    creeLe: String(v.created_at ?? ""),
    delai: typeof v.delai === "string" ? v.delai : null,
    messages: ((v.messages ?? []) as Array<Record<string, unknown>>).map((m) => ({
      auteur: m.auteur === "equipe" ? "equipe" : "demandeur",
      contenu: String(m.contenu ?? ""),
      le: String(m.le ?? ""),
    })),
  };
}

export async function relancer(id: string, message: string) {
  const { error } = await supabase.rpc("support_relancer", { p_id: id, p_message: message.trim() });
  if (error) throw erreur(error);
}

export async function resoudre(id: string) {
  const { error } = await supabase.rpc("support_resoudre", { p_id: id });
  if (error) throw erreur(error);
}
