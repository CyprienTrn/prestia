import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import {
  envoyerMessage,
  listerConversations,
  listerMessages,
  marquerLue,
  mesSignalements,
  versMessage,
  type Conversation,
  type LigneMessage,
  type Message,
  type RoleMessagerie,
} from "@/lib/messagerieService";

export const clesMessagerie = {
  tout: ["messagerie"] as const,
  conversations: ["messagerie", "conversations"] as const,
  messages: (id: string) => ["messagerie", "messages", id] as const,
  signalements: (id: string) => ["messagerie", "signalements", id] as const,
};

type Fil = { messages: Message[]; complet: boolean };

/* ================================================================== */
/* Fusion des messages (serveur, temps réel, envois en cours)          */
/* ================================================================== */

/** Union par identifiant ; la version serveur remplace l'envoi en cours. Tri chronologique, envois en cours à la fin. */
function fusionner(existants: Message[], nouveaux: Message[]): Message[] {
  const parId = new Map(existants.map((m) => [m.id, m]));
  for (const m of nouveaux) {
    const avant = parId.get(m.id);
    // Une copie locale « en cours » ne doit pas écraser la version déjà confirmée.
    if (avant && !avant.statut && m.statut) continue;
    parId.set(m.id, m);
  }
  return [...parId.values()].sort((a, b) => {
    if (!!a.statut !== !!b.statut) return a.statut ? 1 : -1;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function integrerMessage(queryClient: QueryClient, message: Message) {
  queryClient.setQueryData<Fil>(clesMessagerie.messages(message.conversationId), (fil) =>
    fil ? { ...fil, messages: fusionner(fil.messages, [message]) } : fil,
  );
}

/* ================================================================== */
/* Temps réel : un seul canal partagé par toute l'application          */
/* ================================================================== */

type Abonnement = { canal: ReturnType<typeof supabase.channel>; utilisateurs: number; userId: string };
let abonnement: Abonnement | null = null;

function abonner(queryClient: QueryClient, userId: string) {
  if (abonnement && abonnement.userId !== userId) {
    supabase.removeChannel(abonnement.canal);
    abonnement = null;
  }
  if (abonnement) {
    abonnement.utilisateurs++;
  } else {
    const rafraichirListe = () => queryClient.invalidateQueries({ queryKey: clesMessagerie.conversations });
    const canal = supabase
      .channel(`messagerie:${userId}`)
      // Les règles RLS filtrent côté serveur : on ne reçoit que ses propres conversations.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (charge: { new: LigneMessage }) => {
        integrerMessage(queryClient, versMessage(charge.new));
        // Le message est arrivé : son auteur a fini d'écrire (dans la liste comme dans la discussion).
        effacerSaisie(charge.new.conversation_id, charge.new.auteur_id);
        rafraichirListe();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (charge: { new: LigneMessage }) => {
        integrerMessage(queryClient, versMessage(charge.new));
        rafraichirListe();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, rafraichirListe)
      .subscribe((statut: string) => {
        // Après une coupure réseau : on rattrape ce qui a pu être manqué.
        if (statut === "SUBSCRIBED") queryClient.invalidateQueries({ queryKey: clesMessagerie.tout });
      });
    abonnement = { canal, utilisateurs: 1, userId };
  }

  return () => {
    if (!abonnement) return;
    abonnement.utilisateurs--;
    if (abonnement.utilisateurs <= 0) {
      supabase.removeChannel(abonnement.canal);
      abonnement = null;
    }
  };
}

export function useMessagerieTempsReel() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  useEffect(() => (userId ? abonner(queryClient, userId) : undefined), [queryClient, userId]);
}

/* ================================================================== */
/* Conversations et non lus                                            */
/* ================================================================== */

export function useConversations() {
  const { user } = useAuth();
  useMessagerieTempsReel();
  return useQuery({
    queryKey: clesMessagerie.conversations,
    queryFn: listerConversations,
    enabled: !!user,
    staleTime: 30_000,
  });
}

/** Nombre de messages non lus, tous rôles confondus ou pour un rôle donné. */
export function useNonLus(role?: RoleMessagerie) {
  const { data } = useConversations();
  return useMemo(
    () => (data ?? []).filter((c) => !role || c.monRole === role).reduce((total, c) => total + c.nonLus, 0),
    [data, role],
  );
}

function majConversation(queryClient: QueryClient, id: string, maj: (c: Conversation) => Conversation) {
  queryClient.setQueryData<Conversation[]>(clesMessagerie.conversations, (liste) => {
    if (!liste) return liste;
    const suivantes = liste.map((c) => (c.id === id ? maj(c) : c));
    return suivantes.sort((a, b) =>
      (b.dernierMessageAt ?? b.createdAt).localeCompare(a.dernierMessageAt ?? a.createdAt),
    );
  });
}

/* ================================================================== */
/* Fil d'une conversation                                              */
/* ================================================================== */

export function useFil(conversationId: string) {
  const queryClient = useQueryClient();
  const cle = clesMessagerie.messages(conversationId);
  const [chargementPrecedents, setChargementPrecedents] = useState(false);

  const requete = useQuery({
    queryKey: cle,
    // Recharge la page la plus récente sans perdre les messages plus anciens déjà affichés.
    queryFn: async (): Promise<Fil> => {
      const frais = await listerMessages(conversationId);
      const actuel = queryClient.getQueryData<Fil>(cle);
      return actuel
        ? { messages: fusionner(actuel.messages, frais.messages), complet: actuel.complet }
        : frais;
    },
    staleTime: 60_000,
  });

  const chargerPrecedents = useCallback(async () => {
    const fil = queryClient.getQueryData<Fil>(cle);
    const plusAncien = fil?.messages.find((m) => !m.statut);
    if (!fil || fil.complet || !plusAncien || chargementPrecedents) return;
    setChargementPrecedents(true);
    try {
      const page = await listerMessages(conversationId, plusAncien.createdAt);
      queryClient.setQueryData<Fil>(cle, (actuel) =>
        actuel ? { messages: fusionner(actuel.messages, page.messages), complet: page.complet } : actuel,
      );
    } finally {
      setChargementPrecedents(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, chargementPrecedents, queryClient]);

  return {
    ...requete,
    messages: requete.data?.messages ?? [],
    complet: requete.data?.complet ?? false,
    chargerPrecedents,
    chargementPrecedents,
  };
}

/** Envoi optimiste : le message apparaît aussitôt, puis est confirmé ou marqué « non envoyé ». */
export function useEnvoi(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [erreur, setErreur] = useState<string | null>(null);

  const expedier = useCallback(
    async (message: Message) => {
      integrerMessage(queryClient, { ...message, statut: "envoi" });
      try {
        const confirme = await envoyerMessage(conversationId, message.id, message.contenu);
        integrerMessage(queryClient, confirme);
        majConversation(queryClient, conversationId, (c) => ({
          ...c,
          apercu: confirme.contenu,
          dernierMessageAt: confirme.createdAt,
          dernierAuteurEstMoi: true,
        }));
        setErreur(null);
      } catch (e) {
        integrerMessage(queryClient, { ...message, statut: "echec" });
        setErreur(e instanceof Error ? e.message : "Le message n'a pas pu être envoyé.");
        queryClient.invalidateQueries({ queryKey: clesMessagerie.conversations });
      }
    },
    [conversationId, queryClient],
  );

  const envoyer = useCallback(
    (contenu: string) => {
      if (!user) return;
      void expedier({
        id: crypto.randomUUID(),
        conversationId,
        auteurId: user.id,
        contenu,
        createdAt: new Date().toISOString(),
        supprime: false,
      });
    },
    [conversationId, expedier, user],
  );

  /** Renvoie avec le même identifiant : si le premier envoi était en fait passé, pas de doublon. */
  const reessayer = useCallback((message: Message) => void expedier({ ...message, statut: undefined }), [expedier]);

  const abandonner = useCallback(
    (message: Message) => {
      queryClient.setQueryData<Fil>(clesMessagerie.messages(conversationId), (fil) =>
        fil ? { ...fil, messages: fil.messages.filter((m) => m.id !== message.id) } : fil,
      );
    },
    [conversationId, queryClient],
  );

  return { envoyer, reessayer, abandonner, erreur, effacerErreur: () => setErreur(null) };
}

/** Marque la conversation comme lue tant qu'elle est affichée et que l'onglet est visible. */
export function useLecture(conversation: Conversation | null) {
  const queryClient = useQueryClient();
  const id = conversation?.id;
  const nonLus = conversation?.nonLus ?? 0;

  useEffect(() => {
    if (!id) return;
    const lire = () => {
      if (document.visibilityState !== "visible" || nonLus === 0) return;
      majConversation(queryClient, id, (c) => ({ ...c, nonLus: 0 }));
      marquerLue(id).catch(() => queryClient.invalidateQueries({ queryKey: clesMessagerie.conversations }));
    };
    lire();
    document.addEventListener("visibilitychange", lire);
    return () => document.removeEventListener("visibilitychange", lire);
  }, [id, nonLus, queryClient]);
}

export function useMesSignalements(conversationId: string) {
  return useQuery({
    queryKey: clesMessagerie.signalements(conversationId),
    queryFn: () => mesSignalements(conversationId),
    staleTime: 5 * 60_000,
  });
}

/* ================================================================== */
/* Présence et « en train d'écrire »                                   */
/* ================================================================== */

const DELAI_SAISIE = 2500;
/** Sans nouveau signal, l'indicateur s'éteint après ce délai (le signal est répété toutes les 2,5 s). */
const DUREE_INDICATEUR = DELAI_SAISIE + 2000;
/** La liste écoute au plus les conversations les plus récentes (chaque conversation = un canal). */
export const CONVERSATIONS_ECOUTEES = 30;

/**
 * Un seul canal par conversation (« discussion:<id> »), partagé par la liste et la discussion ouverte :
 * deux canaux sur le même sujet dans un même onglet se gêneraient côté serveur.
 * - la liste s'y abonne pour savoir qui est en train d'écrire ;
 * - la discussion ouverte y annonce en plus sa présence (« En ligne ») et envoie le signal de saisie.
 * Rien n'est enregistré en base.
 */
type CanalConversation = {
  canal: ReturnType<typeof supabase.channel>;
  monId: string;
  /** Composants abonnés (liste, discussion). */
  abonnes: number;
  /** Discussions ouvertes : tant qu'il y en a une, on signale sa présence. */
  presences: number;
  pret: boolean;
};

type Saisie = { auteur: string; jusqua: number };

const canaux = new Map<string, CanalConversation>();
const saisies = new Map<string, Saisie>();
const presents = new Map<string, string[]>();
const minuteurs = new Map<string, ReturnType<typeof setTimeout>>();
const ecouteurs = new Set<() => void>();
let version = 0;

function prevenir() {
  version++;
  for (const ecouteur of ecouteurs) ecouteur();
}

function effacerSaisie(conversationId: string, auteur?: string) {
  const saisie = saisies.get(conversationId);
  if (!saisie || (auteur && saisie.auteur !== auteur)) return;
  saisies.delete(conversationId);
  clearTimeout(minuteurs.get(conversationId));
  minuteurs.delete(conversationId);
  prevenir();
}

function noterSaisie(conversationId: string, auteur: string) {
  saisies.set(conversationId, { auteur, jusqua: Date.now() + DUREE_INDICATEUR });
  clearTimeout(minuteurs.get(conversationId));
  minuteurs.set(conversationId, setTimeout(() => effacerSaisie(conversationId, auteur), DUREE_INDICATEUR));
  prevenir();
}

function rejoindre(conversationId: string, monId: string) {
  const existant = canaux.get(conversationId);
  if (existant && existant.monId === monId) {
    existant.abonnes++;
    return;
  }
  if (existant) quitterDefinitivement(conversationId);

  const canal = supabase.channel(`discussion:${conversationId}`, {
    config: { presence: { key: monId }, broadcast: { self: false } },
  });
  const entree: CanalConversation = { canal, monId, abonnes: 1, presences: 0, pret: false };
  canaux.set(conversationId, entree);

  canal
    .on("presence", { event: "sync" }, () => {
      presents.set(conversationId, Object.keys(canal.presenceState()));
      prevenir();
    })
    .on("broadcast", { event: "saisie" }, (charge: { payload?: { auteur?: string; actif?: boolean } }) => {
      const auteur = charge.payload?.auteur;
      // Ses propres signaux (autre onglet du même compte) ne comptent pas.
      if (!auteur || auteur === monId) return;
      if (charge.payload?.actif === false) effacerSaisie(conversationId, auteur);
      else noterSaisie(conversationId, auteur);
    })
    .subscribe(async (statut: string) => {
      if (statut !== "SUBSCRIBED") return;
      entree.pret = true;
      if (entree.presences > 0) await canal.track({ depuis: new Date().toISOString() });
    });
}

function quitterDefinitivement(conversationId: string) {
  const entree = canaux.get(conversationId);
  if (!entree) return;
  canaux.delete(conversationId);
  supabase.removeChannel(entree.canal);
  presents.delete(conversationId);
  saisies.delete(conversationId);
  clearTimeout(minuteurs.get(conversationId));
  minuteurs.delete(conversationId);
  prevenir();
}

function quitter(conversationId: string) {
  const entree = canaux.get(conversationId);
  if (!entree) return;
  entree.abonnes--;
  if (entree.abonnes <= 0) quitterDefinitivement(conversationId);
}

function annoncerPresence(conversationId: string, active: boolean) {
  const entree = canaux.get(conversationId);
  if (!entree) return;
  entree.presences += active ? 1 : -1;
  if (!entree.pret) return;
  if (active && entree.presences === 1) void entree.canal.track({ depuis: new Date().toISOString() });
  if (!active && entree.presences === 0) void entree.canal.untrack();
}

function envoyerSignal(conversationId: string, auteur: string, actif: boolean) {
  void canaux.get(conversationId)?.canal.send({ type: "broadcast", event: "saisie", payload: { auteur, actif } });
}

/** Relit l'état partagé à chaque changement (saisie, présence). */
function useEtatLive() {
  return useSyncExternalStore(
    (ecouteur) => {
      ecouteurs.add(ecouteur);
      return () => ecouteurs.delete(ecouteur);
    },
    () => version,
  );
}

/** Pour les tests : remet l'état partagé à zéro. */
export function reinitialiserLive() {
  for (const id of [...canaux.keys()]) quitterDefinitivement(id);
  saisies.clear();
  presents.clear();
}

/**
 * Conversations où l'autre personne est en train d'écrire, pour la liste des messages.
 * Renvoie les identifiants concernés (seul l'interlocuteur de chaque conversation compte).
 */
export function useSaisiesEnCours(conversations: Array<Pick<Conversation, "id" | "interlocuteurId" | "bloquee">>) {
  const { user } = useAuth();
  const monId = user?.id;
  useEtatLive();

  const ecoutees = conversations
    .filter((c) => !c.bloquee)
    .slice(0, CONVERSATIONS_ECOUTEES)
    .map((c) => c.id);
  const cle = ecoutees.join(",");

  useEffect(() => {
    if (!monId || !cle) return;
    const ids = cle.split(",");
    for (const id of ids) rejoindre(id, monId);
    return () => {
      for (const id of ids) quitter(id);
    };
  }, [cle, monId]);

  const maintenant = Date.now();
  return new Set(
    conversations
      .filter((c) => {
        const saisie = saisies.get(c.id);
        return !c.bloquee && !!saisie && saisie.auteur === c.interlocuteurId && saisie.jusqua > maintenant;
      })
      .map((c) => c.id),
  );
}

/**
 * Discussion ouverte : présence de l'autre personne, signal « en train d'écrire » dans les deux sens.
 */
export function useDiscussionLive(conversationId: string, interlocuteurId: string) {
  const { user } = useAuth();
  const monId = user?.id;
  const dernierSignal = useRef(0);
  useEtatLive();

  useEffect(() => {
    if (!monId) return;
    rejoindre(conversationId, monId);
    annoncerPresence(conversationId, true);
    return () => {
      annoncerPresence(conversationId, false);
      quitter(conversationId);
    };
  }, [conversationId, monId]);

  const enLigne = (presents.get(conversationId) ?? []).includes(interlocuteurId);
  const saisie = saisies.get(conversationId);
  const ecrit = !!saisie && saisie.auteur === interlocuteurId && saisie.jusqua > Date.now();

  /** Éteint l'indicateur (ex. le message de l'autre personne vient d'arriver). */
  const setEcrit = useCallback(
    (valeur: boolean) => {
      if (!valeur) effacerSaisie(conversationId, interlocuteurId);
    },
    [conversationId, interlocuteurId],
  );

  /** À appeler à chaque frappe : un signal au plus toutes les 2,5 s. */
  const signalerSaisie = useCallback(() => {
    const maintenant = Date.now();
    if (!monId || maintenant - dernierSignal.current < DELAI_SAISIE) return;
    dernierSignal.current = maintenant;
    envoyerSignal(conversationId, monId, true);
  }, [conversationId, monId]);

  /** À l'envoi ou quand le champ est vidé. */
  const arreterSaisie = useCallback(() => {
    if (!monId || dernierSignal.current === 0) return;
    dernierSignal.current = 0;
    envoyerSignal(conversationId, monId, false);
  }, [conversationId, monId]);

  return { enLigne, ecrit, setEcrit, signalerSaisie, arreterSaisie };
}
