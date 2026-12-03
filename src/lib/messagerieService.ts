import { supabase } from "@/lib/supabase";
import { urlAvatar } from "@/lib/compte";

/* ================================================================== */
/* Types                                                               */
/* ================================================================== */

export type RoleMessagerie = "pro" | "client";

export type Conversation = {
  id: string;
  monRole: RoleMessagerie;
  /** Compte de l'autre personne (pour la présence en ligne). */
  interlocuteurId: string;
  nom: string;
  avatarUrl: string;
  /** Côté cliente : adresse de la page publique et teinte de la professionnel. */
  slug: string | null;
  teinte: string | null;
  createdAt: string;
  dernierMessageAt: string | null;
  apercu: string;
  dernierAuteurEstMoi: boolean;
  nonLus: number;
  bloquee: boolean;
  bloqueeParMoi: boolean;
  /** Dernière lecture de la conversation par l'autre personne (« Vu »). */
  luParAutreAt: string | null;
};

export type Message = {
  id: string;
  conversationId: string;
  auteurId: string;
  contenu: string;
  createdAt: string;
  supprime: boolean;
  /** Uniquement côté navigateur, le temps de l'envoi. */
  statut?: "envoi" | "echec";
};

export const MOTIFS_SIGNALEMENT = [
  { valeur: "harcelement", libelle: "Harcèlement ou propos insultants" },
  { valeur: "spam", libelle: "Publicité ou messages répétés" },
  { valeur: "arnaque", libelle: "Tentative d'arnaque" },
  { valeur: "contenu_inapproprie", libelle: "Contenu choquant ou inapproprié" },
  { valeur: "autre", libelle: "Autre raison" },
] as const;

export type MotifSignalement = (typeof MOTIFS_SIGNALEMENT)[number]["valeur"];

export const LONGUEUR_MAX = 2000;
export const MESSAGES_PAR_PAGE = 40;

/* ================================================================== */
/* Lecture des lignes                                                  */
/* ================================================================== */

type LigneConversation = {
  id: string;
  mon_role: RoleMessagerie;
  interlocuteur_id: string;
  interlocuteur_nom: string;
  interlocuteur_avatar: string | null;
  pro_slug: string | null;
  pro_teinte: string | null;
  created_at: string;
  dernier_message_at: string | null;
  apercu: string | null;
  dernier_auteur_est_moi: boolean | null;
  non_lus: number | null;
  bloquee: boolean;
  bloquee_par_moi: boolean | null;
  lu_par_autre_at: string | null;
};

export type LigneMessage = {
  id: string;
  conversation_id: string;
  auteur_id: string;
  contenu: string;
  created_at: string;
  supprime_at: string | null;
};

const versConversation = (l: LigneConversation): Conversation => ({
  id: l.id,
  monRole: l.mon_role,
  interlocuteurId: l.interlocuteur_id,
  nom: l.interlocuteur_nom,
  avatarUrl: urlAvatar(l.interlocuteur_avatar),
  slug: l.pro_slug,
  teinte: l.pro_teinte,
  createdAt: l.created_at,
  dernierMessageAt: l.dernier_message_at,
  apercu: l.apercu ?? "",
  dernierAuteurEstMoi: !!l.dernier_auteur_est_moi,
  nonLus: l.non_lus ?? 0,
  bloquee: l.bloquee,
  bloqueeParMoi: !!l.bloquee_par_moi,
  luParAutreAt: l.lu_par_autre_at,
});

export const versMessage = (l: LigneMessage): Message => ({
  id: l.id,
  conversationId: l.conversation_id,
  auteurId: l.auteur_id,
  contenu: l.contenu,
  createdAt: l.created_at,
  supprime: !!l.supprime_at,
});

/* ================================================================== */
/* Erreurs lisibles                                                    */
/* ================================================================== */

const MESSAGES_ERREUR: Record<string, string> = {
  connexion_requise: "Connectez-vous pour envoyer un message.",
  professionnel_introuvable: "Cette professionnel n'est plus disponible sur Prestia.",
  conversation_avec_soi_meme: "C'est votre propre page : vos clients vous écrivent d'ici.",
  trop_de_conversations: "Vous avez ouvert beaucoup de conversations récemment. Réessayez dans un moment.",
  trop_de_messages: "Vous envoyez beaucoup de messages à la suite. Patientez quelques secondes.",
  message_introuvable: "Ce message n'est plus disponible.",
  conversation_introuvable: "Cette conversation n'est plus disponible.",
  signalement_de_soi_meme: "Vous ne pouvez pas signaler votre propre message.",
};

export class ErreurMessagerie extends Error {}

function erreur(e: { message: string; code?: string }): ErreurMessagerie {
  const cle = Object.keys(MESSAGES_ERREUR).find((c) => e.message.includes(c));
  if (cle) return new ErreurMessagerie(MESSAGES_ERREUR[cle]);
  if (e.code === "42501" || /row-level security/i.test(e.message)) {
    return new ErreurMessagerie("Vous ne pouvez plus écrire dans cette conversation.");
  }
  return new ErreurMessagerie("La connexion a échoué. Vérifiez votre réseau puis réessayez.");
}

/* ================================================================== */
/* Appels                                                              */
/* ================================================================== */

export async function listerConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase.rpc("mes_conversations");
  if (error) throw erreur(error);
  return ((data ?? []) as LigneConversation[]).map(versConversation);
}

/** Ouvre (ou retrouve) la conversation avec une professionnel et renvoie son identifiant. */
export async function ouvrirConversation(proId: string): Promise<string> {
  const { data, error } = await supabase.rpc("ouvrir_conversation", { p_pro_id: proId });
  if (error) throw erreur(error);
  return data as string;
}

/** Messages d'une conversation, du plus ancien au plus récent ; `avant` pour remonter le fil. */
export async function listerMessages(conversationId: string, avant?: string) {
  let requete = supabase
    .from("messages")
    .select("id, conversation_id, auteur_id, contenu, created_at, supprime_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MESSAGES_PAR_PAGE);
  if (avant) requete = requete.lt("created_at", avant);
  const { data, error } = await requete;
  if (error) throw erreur(error);
  const lignes = (data ?? []) as LigneMessage[];
  return { messages: lignes.map(versMessage).reverse(), complet: lignes.length < MESSAGES_PAR_PAGE };
}

/** Envoi avec un identifiant choisi côté navigateur : l'écho temps réel est reconnu sans doublon. */
export async function envoyerMessage(conversationId: string, id: string, contenu: string): Promise<Message> {
  const { data, error } = await supabase
    .from("messages")
    .insert({ id, conversation_id: conversationId, contenu })
    .select("id, conversation_id, auteur_id, contenu, created_at, supprime_at")
    .single();
  if (error?.code === "23505") {
    // Renvoi d'un message déjà arrivé (réponse perdue en route) : on récupère la version enregistrée.
    const { data: existant, error: erreurLecture } = await supabase
      .from("messages")
      .select("id, conversation_id, auteur_id, contenu, created_at, supprime_at")
      .eq("id", id)
      .single();
    if (erreurLecture) throw erreur(erreurLecture);
    return versMessage(existant as LigneMessage);
  }
  if (error) throw erreur(error);
  return versMessage(data as LigneMessage);
}

export async function marquerLue(conversationId: string) {
  const { error } = await supabase.rpc("marquer_conversation_lue", { p_conversation_id: conversationId });
  if (error) throw erreur(error);
}

export async function bloquerConversation(conversationId: string, bloquer: boolean) {
  const { error } = await supabase.rpc("bloquer_conversation", { p_conversation_id: conversationId, p_bloquer: bloquer });
  if (error) throw erreur(error);
}

export async function supprimerMessage(messageId: string) {
  const { error } = await supabase.rpc("supprimer_message", { p_message_id: messageId });
  if (error) throw erreur(error);
}

export async function signalerMessage(messageId: string, motif: MotifSignalement, details: string, bloquer: boolean) {
  const { error } = await supabase.rpc("signaler_message", {
    p_message_id: messageId,
    p_motif: motif,
    p_details: details,
    p_bloquer: bloquer,
  });
  if (error) throw erreur(error);
}

/** Messages déjà signalés par moi dans une conversation. */
export async function mesSignalements(conversationId: string): Promise<string[]> {
  const { data, error } = await supabase.from("signalements").select("message_id").eq("conversation_id", conversationId);
  if (error) throw erreur(error);
  return ((data ?? []) as Array<{ message_id: string | null }>).flatMap((s) => (s.message_id ? [s.message_id] : []));
}
