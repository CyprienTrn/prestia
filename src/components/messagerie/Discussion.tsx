import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  IconeCadenas,
  IconeChevronGauche,
  IconeCorbeille,
  boutonIconeDiscret,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { useAuth } from "@/hooks/useAuth";
import {
  clesMessagerie,
  useDiscussionLive,
  useEnvoi,
  useFil,
  useLecture,
  useMesSignalements,
} from "@/hooks/useMessagerie";
import {
  LONGUEUR_MAX,
  bloquerConversation,
  signalerMessage,
  supprimerMessage,
  type Conversation,
  type Message,
  type MotifSignalement,
} from "@/lib/messagerieService";
import { prenomCompte } from "@/lib/compte";
import {
  Avatar,
  IconeBloquer,
  IconeCopier,
  IconeDrapeau,
  IconeEnvoyer,
  IconeFlecheBas,
  IconePlusActions,
  TexteAvecLiens,
  estEmojiSeul,
  formatHeureMessage,
  formatJourFil,
  memeJour,
} from "@/components/messagerie/outils";
import { PanneauBlocage, PanneauSignalement } from "@/components/messagerie/PanneauxModeration";

/** Messages d'une même personne à moins de 5 minutes d'écart : une seule grappe de bulles. */
const ECART_GROUPE = 5 * 60_000;

const SUGGESTIONS = [
  "Bonjour, avez-vous des disponibilités cette semaine ?",
  "Bonjour, je voudrais un conseil avant de réserver.",
  "Bonjour, combien de temps tient une pose ?",
];

/* ================================================================== */
/* Brouillons : gardés par conversation le temps de la session          */
/* ================================================================== */

const cleBrouillon = (id: string) => `prestia:brouillon:${id}`;
function lireBrouillon(id: string) {
  try {
    return sessionStorage.getItem(cleBrouillon(id)) ?? "";
  } catch {
    return "";
  }
}
function ecrireBrouillon(id: string, texte: string) {
  try {
    if (texte) sessionStorage.setItem(cleBrouillon(id), texte);
    else sessionStorage.removeItem(cleBrouillon(id));
  } catch {
    /* stockage indisponible : tant pis pour le brouillon */
  }
}

/* ================================================================== */
/* Discussion                                                          */
/* ================================================================== */

type Element =
  | { type: "jour"; cle: string; libelle: string }
  | { type: "message"; message: Message; moi: boolean; debutGroupe: boolean; finGroupe: boolean };

export function Discussion({ conversation, base }: { conversation: Conversation; base: string }) {
  const { user } = useAuth();
  const monId = user?.id ?? "";
  const queryClient = useQueryClient();
  const estCliente = conversation.monRole === "client";

  const fil = useFil(conversation.id);
  const envoi = useEnvoi(conversation.id);
  const live = useDiscussionLive(conversation.id, conversation.interlocuteurId);
  const signalements = useMesSignalements(conversation.id);
  useLecture(conversation);

  const [texte, setTexte] = useState(() => lireBrouillon(conversation.id));
  const [selection, setSelection] = useState<string | null>(null);
  const [aSignaler, setASignaler] = useState<Message | null>(null);
  const [blocageOuvert, setBlocageOuvert] = useState(false);
  const [annonce, setAnnonce] = useState<string | null>(null);
  const [nouveaux, setNouveaux] = useState(0);
  const champRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => ecrireBrouillon(conversation.id, texte), [conversation.id, texte]);
  useEffect(() => {
    if (!annonce) return;
    const minuteur = setTimeout(() => setAnnonce(null), 3200);
    return () => clearTimeout(minuteur);
  }, [annonce]);

  /* ---------------- Défilement ---------------- */

  const zoneRef = useRef<HTMLDivElement>(null);
  const enBasRef = useRef(true);
  const premierRef = useRef<string | null>(null);
  const dernierRef = useRef<string | null>(null);
  const hauteurAvantRef = useRef<number | null>(null);

  const allerEnBas = (comportement: ScrollBehavior = "auto") => {
    const zone = zoneRef.current;
    if (zone) zone.scrollTo({ top: zone.scrollHeight, behavior: comportement });
    setNouveaux(0);
  };

  async function chargerPrecedents() {
    if (fil.complet || fil.chargementPrecedents) return;
    hauteurAvantRef.current = zoneRef.current?.scrollHeight ?? null;
    await fil.chargerPrecedents();
  }

  function surDefilement() {
    const zone = zoneRef.current;
    if (!zone) return;
    enBasRef.current = zone.scrollHeight - zone.scrollTop - zone.clientHeight < 120;
    if (enBasRef.current && nouveaux) setNouveaux(0);
    if (zone.scrollTop < 160) void chargerPrecedents();
  }

  useLayoutEffect(() => {
    const messages = fil.messages;
    const zone = zoneRef.current;
    if (messages.length === 0) return;
    const premier = messages[0].id;
    const dernier = messages[messages.length - 1];

    if (dernierRef.current === null) {
      allerEnBas();
    } else if (premier !== premierRef.current && hauteurAvantRef.current !== null && zone) {
      // Messages plus anciens ajoutés en haut : on garde la lecture à la même place.
      zone.scrollTop += zone.scrollHeight - hauteurAvantRef.current;
      hauteurAvantRef.current = null;
    } else if (dernier.id !== dernierRef.current) {
      if (dernier.auteurId === monId || enBasRef.current) allerEnBas("smooth");
      else setNouveaux((n) => n + 1);
      if (dernier.auteurId !== monId) live.setEcrit(false);
    }
    premierRef.current = premier;
    dernierRef.current = dernier.id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fil.messages]);

  useEffect(() => {
    if (live.ecrit && enBasRef.current) allerEnBas("smooth");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.ecrit]);

  /* ---------------- Grappes et séparateurs ---------------- */

  const elements = useMemo<Element[]>(() => {
    const liste: Element[] = [];
    fil.messages.forEach((m, i) => {
      const avant = fil.messages[i - 1];
      const apres = fil.messages[i + 1];
      if (!avant || !memeJour(avant.createdAt, m.createdAt)) {
        liste.push({ type: "jour", cle: `jour-${m.createdAt.slice(0, 10)}-${m.id}`, libelle: formatJourFil(m.createdAt) });
      }
      const lie = (a: Message | undefined, b: Message | undefined) =>
        !!a && !!b && a.auteurId === b.auteurId && memeJour(a.createdAt, b.createdAt) &&
        Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < ECART_GROUPE;
      liste.push({
        type: "message",
        message: m,
        moi: m.auteurId === monId,
        debutGroupe: !lie(avant, m),
        finGroupe: !lie(m, apres),
      });
    });
    return liste;
  }, [fil.messages, monId]);

  /** Mon dernier message confirmé, s'il a été lu par l'autre personne. */
  const idVu = useMemo(() => {
    const miens = fil.messages.filter((m) => m.auteurId === monId && !m.statut && !m.supprime);
    const dernier = miens[miens.length - 1];
    if (!dernier || !conversation.luParAutreAt) return null;
    return new Date(conversation.luParAutreAt) >= new Date(dernier.createdAt) ? dernier.id : null;
  }, [fil.messages, monId, conversation.luParAutreAt]);

  /* ---------------- Actions ---------------- */

  function envoyer(event?: FormEvent) {
    event?.preventDefault();
    const contenu = texte.trim();
    if (!contenu || contenu.length > LONGUEUR_MAX || conversation.bloquee) return;
    envoi.envoyer(contenu);
    setTexte("");
    live.arreterSaisie();
    champRef.current?.focus();
  }

  const majConversation = (maj: Partial<Conversation>) =>
    queryClient.setQueryData<Conversation[]>(clesMessagerie.conversations, (liste) =>
      liste?.map((c) => (c.id === conversation.id ? { ...c, ...maj } : c)),
    );

  async function bloquer(etat: boolean) {
    await bloquerConversation(conversation.id, etat);
    majConversation({ bloquee: etat, bloqueeParMoi: etat });
    setBlocageOuvert(false);
    setAnnonce(etat ? "Conversation bloquée." : "Conversation débloquée.");
    void queryClient.invalidateQueries({ queryKey: clesMessagerie.conversations });
  }

  async function supprimer(message: Message) {
    try {
      await supprimerMessage(message.id);
      queryClient.setQueryData<{ messages: Message[]; complet: boolean }>(clesMessagerie.messages(conversation.id), (f) =>
        f ? { ...f, messages: f.messages.map((m) => (m.id === message.id ? { ...m, contenu: "", supprime: true } : m)) } : f,
      );
      setSelection(null);
      void queryClient.invalidateQueries({ queryKey: clesMessagerie.conversations });
    } catch (e) {
      setAnnonce(e instanceof Error ? e.message : "La suppression n'a pas abouti.");
    }
  }

  async function signaler(motif: MotifSignalement, details: string, avecBlocage: boolean) {
    if (!aSignaler) return;
    await signalerMessage(aSignaler.id, motif, details, avecBlocage);
    queryClient.setQueryData<string[]>(clesMessagerie.signalements(conversation.id), (ids) => [...(ids ?? []), aSignaler.id]);
    if (avecBlocage) majConversation({ bloquee: true, bloqueeParMoi: true });
    setASignaler(null);
    setSelection(null);
    setAnnonce("Merci. Votre signalement a été transmis à l'équipe Prestia.");
  }

  async function copier(message: Message) {
    try {
      await navigator.clipboard.writeText(message.contenu);
      setAnnonce("Message copié.");
    } catch {
      setAnnonce("La copie n'est pas disponible sur cet appareil.");
    }
    setSelection(null);
  }

  /* ---------------- Rendu ---------------- */

  const signales = new Set(signalements.data ?? []);
  const sousTitre = live.ecrit ? (
    <span className="text-prune">est en train d'écrire…</span>
  ) : live.enLigne ? (
    <span className="text-sauge">En ligne</span>
  ) : estCliente ? (
    "Prothésiste ongulaire"
  ) : (
    "Client"
  );

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:z-auto lg:h-full lg:min-h-0"
      onKeyDown={(event) => event.key === "Escape" && setSelection(null)}
    >
      {/* ---------- En-tête ---------- */}
      <header className="flex flex-none items-center gap-3 border-b border-line bg-raised px-2 py-2.5 pt-[max(10px,env(safe-area-inset-top))] sm:px-4 lg:pt-2.5">
        <Link to={base} aria-label="Retour aux conversations" className={cx(boutonIconeDiscret, "h-11 w-11 lg:hidden")}>
          <IconeChevronGauche />
        </Link>
        <Avatar nom={conversation.nom} url={conversation.avatarUrl} teinte={conversation.teinte} enLigne={live.enLigne} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">
            {estCliente && conversation.slug ? (
              <Link to={`/pros/${conversation.slug}`} className="text-ink no-underline hover:underline">
                {conversation.nom}
              </Link>
            ) : (
              conversation.nom
            )}
          </p>
          <p className="truncate text-small text-ink-muted" aria-live="polite">
            {sousTitre}
          </p>
        </div>
        {estCliente && conversation.slug && !conversation.bloquee && (
          <Link
            to={`/pros/${conversation.slug}/reserver`}
            className={cx(boutonSecondaire, "hidden h-10 rounded-full px-4 text-small no-underline sm:inline-flex")}
          >
            Réserver
          </Link>
        )}
        <MenuDiscussion
          conversation={conversation}
          onBloquer={() => setBlocageOuvert(true)}
          onDebloquer={() => bloquer(false).catch((e) => setAnnonce(e instanceof Error ? e.message : "Le déblocage n'a pas abouti."))}
        />
      </header>

      {/* ---------- Fil ---------- */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {annonce && (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-0 top-3 z-10 mx-auto w-fit max-w-[90%] rounded-full bg-ink px-4 py-2 text-center text-small text-raised shadow-card"
          >
            {annonce}
          </p>
        )}

        <div
          ref={zoneRef}
          onScroll={surDefilement}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("[data-bulle]") === null) setSelection(null);
          }}
          role="log"
          aria-label={`Messages avec ${conversation.nom}`}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-4 sm:px-6"
        >
          <div className="mx-auto max-w-[720px]">
            {fil.isLoading ? (
              <SqueletteFil />
            ) : fil.isError ? (
              <div className="mx-auto mt-10 max-w-sm rounded-md border border-line bg-raised p-5 text-center">
                <p className="font-semibold text-ink">Les messages n'ont pas pu être chargés.</p>
                <button type="button" onClick={() => fil.refetch()} className="mt-3 text-small font-semibold text-prune hover:underline">
                  Réessayer
                </button>
              </div>
            ) : fil.messages.length === 0 ? (
              <PremierMessage
                conversation={conversation}
                onSuggestion={(suggestion) => {
                  setTexte(suggestion);
                  requestAnimationFrame(() => champRef.current?.focus());
                }}
              />
            ) : (
              <>
                {fil.complet ? (
                  <DebutConversation conversation={conversation} />
                ) : (
                  <div className="flex justify-center pb-4">
                    <button
                      type="button"
                      onClick={() => void chargerPrecedents()}
                      disabled={fil.chargementPrecedents}
                      className="h-9 rounded-full border border-line bg-raised px-4 text-small text-ink-muted transition-colors hover:text-ink disabled:opacity-60"
                    >
                      {fil.chargementPrecedents ? "Chargement…" : "Afficher les messages précédents"}
                    </button>
                  </div>
                )}
                <ol className="pb-1">
                  {elements.map((el) =>
                    el.type === "jour" ? (
                      <li key={el.cle} className="my-5 flex justify-center first:mt-0">
                        <span className="rounded-full bg-nude px-3 py-1 text-label text-ink-muted first-letter:uppercase">
                          {el.libelle}
                        </span>
                      </li>
                    ) : (
                      <Bulle
                        key={el.message.id}
                        {...el}
                        conversation={conversation}
                        vu={el.message.id === idVu}
                        signale={signales.has(el.message.id)}
                        selectionnee={selection === el.message.id}
                        onSelection={() => setSelection((s) => (s === el.message.id ? null : el.message.id))}
                        onCopier={() => void copier(el.message)}
                        onSupprimer={() => void supprimer(el.message)}
                        onSignaler={() => setASignaler(el.message)}
                        onReessayer={() => envoi.reessayer(el.message)}
                        onRetirer={() => envoi.abandonner(el.message)}
                      />
                    ),
                  )}
                </ol>
              </>
            )}
            {live.ecrit && <IndicateurSaisie conversation={conversation} />}
          </div>
        </div>

        {nouveaux > 0 && (
          <button
            type="button"
            onClick={() => allerEnBas("smooth")}
            className="absolute bottom-3 left-1/2 inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-prune px-4 text-small font-semibold text-on-prune shadow-card"
          >
            <IconeFlecheBas />
            {nouveaux > 1 ? `${nouveaux} nouveaux messages` : "Nouveau message"}
          </button>
        )}
      </div>

      {/* ---------- Saisie ou conversation fermée ---------- */}
      {conversation.bloquee ? (
        <BandeauBlocage
          conversation={conversation}
          onDebloquer={() => bloquer(false).catch((e) => setAnnonce(e instanceof Error ? e.message : "Le déblocage n'a pas abouti."))}
        />
      ) : (
        <Composeur
          valeur={texte}
          nom={conversation.nom}
          nomCourt={estCliente ? conversation.nom : prenomCompte(conversation.nom) || conversation.nom}
          champRef={champRef}
          erreur={envoi.erreur}
          onChange={(valeur) => {
            setTexte(valeur);
            if (envoi.erreur) envoi.effacerErreur();
            if (valeur.trim()) live.signalerSaisie();
            else live.arreterSaisie();
          }}
          onEnvoyer={envoyer}
        />
      )}

      {aSignaler && (
        <PanneauSignalement
          message={aSignaler}
          nom={conversation.nom}
          dejaBloquee={conversation.bloquee}
          onFermer={() => setASignaler(null)}
          onEnvoyer={signaler}
        />
      )}
      {blocageOuvert && (
        <PanneauBlocage nom={conversation.nom} onFermer={() => setBlocageOuvert(false)} onConfirmer={() => bloquer(true)} />
      )}
    </div>
  );
}

/* ================================================================== */
/* Menu de la discussion                                               */
/* ================================================================== */

function MenuDiscussion({
  conversation,
  onBloquer,
  onDebloquer,
}: {
  conversation: Conversation;
  onBloquer: () => void;
  onDebloquer: () => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setOuvert(false);
    const echap = (event: globalThis.KeyboardEvent) => event.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  const element =
    "flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-ink no-underline transition-colors hover:bg-nude focus-visible:bg-nude focus-visible:outline-none";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-label="Plus d'actions"
        onClick={() => setOuvert((o) => !o)}
        className={cx(boutonIconeDiscret, "h-11 w-11")}
      >
        <IconePlusActions />
      </button>
      {ouvert && (
        <div role="menu" className="absolute right-0 top-[calc(100%+6px)] z-20 w-64 rounded-lg border border-line bg-raised p-1.5 shadow-card">
          {conversation.monRole === "client" && conversation.slug && (
            <>
              <Link role="menuitem" to={`/pros/${conversation.slug}`} className={element} onClick={() => setOuvert(false)}>
                Voir sa page
              </Link>
              {!conversation.bloquee && (
                <Link role="menuitem" to={`/pros/${conversation.slug}/reserver`} className={cx(element, "sm:hidden")} onClick={() => setOuvert(false)}>
                  Réserver un créneau
                </Link>
              )}
              <span aria-hidden="true" className="my-1 block h-px bg-line" />
            </>
          )}
          {conversation.bloqueeParMoi ? (
            <button type="button" role="menuitem" className={element} onClick={() => (setOuvert(false), onDebloquer())}>
              <IconeBloquer />
              Débloquer la conversation
            </button>
          ) : conversation.bloquee ? (
            <p className="px-3 py-2.5 text-small text-ink-muted">Cette conversation est fermée.</p>
          ) : (
            <button type="button" role="menuitem" className={cx(element, "text-alerte")} onClick={() => (setOuvert(false), onBloquer())}>
              <IconeBloquer />
              Bloquer la conversation
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Bulles                                                              */
/* ================================================================== */

type BulleProps = {
  message: Message;
  moi: boolean;
  debutGroupe: boolean;
  finGroupe: boolean;
  conversation: Conversation;
  vu: boolean;
  signale: boolean;
  selectionnee: boolean;
  onSelection: () => void;
  onCopier: () => void;
  onSupprimer: () => void;
  onSignaler: () => void;
  onReessayer: () => void;
  onRetirer: () => void;
};

function Bulle(props: BulleProps) {
  const { message: m, moi, debutGroupe, finGroupe, conversation, vu, signale, selectionnee } = props;
  const [confirmation, setConfirmation] = useState(false);
  const emoji = !m.supprime && estEmojiSeul(m.contenu);
  const actionnable = !m.supprime && !m.statut;

  useEffect(() => {
    if (!selectionnee) setConfirmation(false);
  }, [selectionnee]);

  // Coins resserrés du côté de l'autrice à l'intérieur d'une grappe ; « pointe » sur le dernier.
  const forme = moi
    ? cx("rounded-[20px] rounded-br-[6px]", !debutGroupe && "rounded-tr-[6px]")
    : cx("rounded-[20px] rounded-bl-[6px]", !debutGroupe && "rounded-tl-[6px]");
  const apparence = m.supprime
    ? "border border-dashed border-line bg-transparent italic text-ink-muted"
    : emoji
      ? "px-1 py-0 text-[40px] leading-tight"
      : moi
        ? "bg-prune text-on-prune"
        : "border border-line bg-raised text-ink";

  return (
    <li className={cx("group flex items-end gap-2", moi && "flex-row-reverse", debutGroupe ? "mt-3" : "mt-0.5")}>
      {!moi && (
        <span className="w-7 flex-none">
          {finGroupe && <Avatar nom={conversation.nom} url={conversation.avatarUrl} teinte={conversation.teinte} taille="s" />}
        </span>
      )}

      <div className={cx("flex min-w-0 max-w-[82%] flex-col sm:max-w-[70%]", moi ? "items-end" : "items-start")}>
        <div className={cx("flex max-w-full items-center gap-1", moi && "flex-row-reverse")}>
          <div
            data-bulle
            onClick={actionnable ? props.onSelection : undefined}
            className={cx(
              "min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
              !emoji && "px-4 py-2.5",
              forme,
              apparence,
              actionnable && "cursor-pointer select-text",
              m.statut === "envoi" && "opacity-70",
              m.statut === "echec" && "ring-2 ring-alerte/60",
              selectionnee && "ring-2 ring-prune/35 ring-offset-2 ring-offset-surface",
            )}
          >
            {m.supprime ? (
              "Message supprimé"
            ) : (
              <TexteAvecLiens
                texte={m.contenu}
                classeLien={cx("underline underline-offset-2", moi ? "text-on-prune" : "text-prune")}
              />
            )}
          </div>
          {actionnable && (
            <button
              type="button"
              data-bulle
              aria-label="Actions sur ce message"
              aria-expanded={selectionnee}
              onClick={props.onSelection}
              className={cx(
                "hidden size-8 flex-none items-center justify-center rounded-full text-ink-muted transition-opacity hover:bg-nude focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune [@media(hover:hover)]:flex",
                selectionnee ? "opacity-100" : "opacity-0 group-hover:opacity-100",
              )}
            >
              <IconePlusActions />
            </button>
          )}
        </div>

        {selectionnee && actionnable && (
          <div data-bulle role="group" aria-label="Actions sur ce message" className={cx("mt-2 flex flex-wrap items-center gap-1.5", moi && "justify-end")}>
            {confirmation ? (
              <>
                <span className="text-small text-ink">Supprimer pour vous deux ?</span>
                <PuceAction ton="alerte" plein onClick={props.onSupprimer}>
                  Supprimer
                </PuceAction>
                <PuceAction onClick={() => setConfirmation(false)}>Annuler</PuceAction>
              </>
            ) : (
              <>
                <PuceAction onClick={props.onCopier}>
                  <IconeCopier /> Copier
                </PuceAction>
                {moi ? (
                  <PuceAction ton="alerte" onClick={() => setConfirmation(true)}>
                    <IconeCorbeille taille={16} /> Supprimer
                  </PuceAction>
                ) : signale ? (
                  <span className="inline-flex h-8 items-center gap-1.5 px-2 text-small text-ink-muted">
                    <IconeDrapeau /> Déjà signalé
                  </span>
                ) : (
                  <PuceAction ton="alerte" onClick={props.onSignaler}>
                    <IconeDrapeau /> Signaler
                  </PuceAction>
                )}
              </>
            )}
          </div>
        )}

        {m.statut === "envoi" ? (
          <span className="mt-1 px-1 text-[11px] text-ink-muted">Envoi…</span>
        ) : m.statut === "echec" ? (
          <span className="mt-1 px-1 text-[12px] text-alerte">
            Non envoyé ·{" "}
            <button type="button" onClick={props.onReessayer} className="font-semibold underline-offset-2 hover:underline">
              Réessayer
            </button>{" "}
            ·{" "}
            <button type="button" onClick={props.onRetirer} className="underline-offset-2 hover:underline">
              Retirer
            </button>
          </span>
        ) : (
          (finGroupe || selectionnee) && (
            <span className="mt-1 px-1 text-[11px] tabular-nums text-ink-muted">
              <time dateTime={m.createdAt}>{formatHeureMessage(m.createdAt)}</time>
              {vu && <span className="text-prune"> · Vu</span>}
              {signale && !moi && " · Signalé"}
            </span>
          )
        )}
      </div>
    </li>
  );
}

function PuceAction({
  children,
  onClick,
  ton,
  plein,
}: {
  children: ReactNode;
  onClick: () => void;
  ton?: "alerte";
  plein?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-small transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
        plein
          ? "bg-alerte font-semibold text-on-prune hover:opacity-90"
          : cx("border border-line bg-raised hover:bg-nude", ton === "alerte" ? "text-alerte" : "text-ink"),
      )}
    >
      {children}
    </button>
  );
}

/* ================================================================== */
/* États du fil                                                        */
/* ================================================================== */

function IndicateurSaisie({ conversation }: { conversation: Conversation }) {
  return (
    <div className="mt-3 flex items-end gap-2">
      <Avatar nom={conversation.nom} url={conversation.avatarUrl} teinte={conversation.teinte} taille="s" />
      <div
        className="rounded-[20px] rounded-bl-[6px] border border-line bg-raised px-4 py-3.5"
        aria-label={`${conversation.nom} est en train d'écrire`}
      >
        {/* Trois petites capsules qui sautillent, en écho à la forme signature. */}
        <span aria-hidden="true" className="flex h-3 items-end gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2.5 w-1.5 animate-bounce rounded-t-full bg-ink-muted/60 motion-reduce:animate-none"
              style={{ animationDelay: `${i * 160}ms`, animationDuration: "900ms" }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

function PremierMessage({ conversation, onSuggestion }: { conversation: Conversation; onSuggestion: (texte: string) => void }) {
  const estCliente = conversation.monRole === "client";
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center py-8 text-center">
      <Avatar nom={conversation.nom} url={conversation.avatarUrl} teinte={conversation.teinte} taille="xl" />
      <p className="mt-4 font-display text-title-2 text-ink">
        {estCliente ? `Écrivez à ${conversation.nom}` : `Conversation avec ${conversation.nom}`}
      </p>
      <p className="mt-1 text-small text-ink-muted">
        {estCliente
          ? "Disponibilités, conseils, tarifs : posez votre question, la réponse arrivera ici."
          : "Aucun message pour l'instant."}
      </p>
      {estCliente && !conversation.bloquee && (
        <div className="mt-6 flex w-full flex-col gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSuggestion(s)}
              className="rounded-[20px] rounded-br-[6px] border border-line bg-raised px-4 py-2.5 text-left text-small text-ink transition-colors hover:border-prune/40 hover:bg-prune-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <p className="mt-6 inline-flex items-center gap-1.5 text-[12px] text-ink-muted">
        <IconeCadenas taille={12} />
        Échanges privés entre vous deux
      </p>
    </div>
  );
}

function DebutConversation({ conversation }: { conversation: Conversation }) {
  return (
    <div className="mb-6 flex flex-col items-center text-center">
      <Avatar nom={conversation.nom} url={conversation.avatarUrl} teinte={conversation.teinte} taille="l" />
      <p className="mt-2 font-semibold text-ink">{conversation.nom}</p>
      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-nude px-3 py-1 text-[12px] text-ink-muted">
        <IconeCadenas taille={12} />
        Échanges privés · touchez un message pour le signaler
      </p>
    </div>
  );
}

function SqueletteFil() {
  const lignes: Array<[boolean, string]> = [
    [false, "w-48"],
    [false, "w-64"],
    [true, "w-40"],
    [false, "w-56"],
    [true, "w-72"],
    [true, "w-32"],
  ];
  return (
    <div aria-label="Chargement des messages" className="space-y-2 pt-6">
      {lignes.map(([moi, largeur], i) => (
        <div key={i} className={cx("flex", moi && "justify-end")}>
          <span
            className={cx(
              "h-10 max-w-[70%] animate-pulse rounded-[20px] motion-reduce:animate-none",
              largeur,
              moi ? "rounded-br-[6px] bg-prune-soft" : "rounded-bl-[6px] bg-nude",
            )}
          />
        </div>
      ))}
    </div>
  );
}

/* ================================================================== */
/* Saisie                                                              */
/* ================================================================== */

type ComposeurProps = {
  valeur: string;
  nom: string;
  /** Prénom d'un client, nom complet d'un atelier. */
  nomCourt: string;
  champRef: RefObject<HTMLTextAreaElement | null>;
  erreur: string | null;
  onChange: (valeur: string) => void;
  onEnvoyer: (event?: FormEvent) => void;
};

function Composeur({ valeur, nom, nomCourt, champRef, erreur, onChange, onEnvoyer }: ComposeurProps) {
  const reste = LONGUEUR_MAX - valeur.length;
  const vide = !valeur.trim();

  // Le champ grandit avec le texte, jusqu'à environ six lignes.
  useLayoutEffect(() => {
    const champ = champRef.current;
    if (!champ) return;
    champ.style.height = "auto";
    champ.style.height = `${Math.min(champ.scrollHeight, 160)}px`;
  }, [valeur, champRef]);

  function touche(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Sur ordinateur : Entrée envoie, Maj + Entrée va à la ligne. Sur mobile, Entrée va à la ligne.
    const pointeurFin = window.matchMedia?.("(pointer: fine)").matches;
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && pointeurFin) {
      event.preventDefault();
      onEnvoyer();
    }
  }

  return (
    <form
      onSubmit={onEnvoyer}
      className="flex-none border-t border-line bg-raised px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 sm:px-4"
    >
      {erreur && (
        <p role="alert" className="mx-auto mb-2 max-w-[720px] px-2 text-small text-alerte">
          {erreur}
        </p>
      )}
      <div className="mx-auto flex max-w-[720px] items-end gap-2 rounded-[24px] border border-line bg-surface py-1.5 pl-4 pr-1.5 transition-colors focus-within:border-prune focus-within:ring-2 focus-within:ring-prune-soft">
        <textarea
          ref={champRef}
          rows={1}
          value={valeur}
          maxLength={LONGUEUR_MAX}
          enterKeyHint="send"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={touche}
          placeholder={`Écrire à ${nomCourt}…`}
          aria-label={`Message pour ${nom}`}
          className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-body text-ink placeholder:text-ink-muted focus:outline-none"
        />
        <button
          type="submit"
          disabled={vide}
          aria-label="Envoyer"
          className={cx(
            "flex size-10 flex-none items-center justify-center rounded-full transition-all",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
            vide ? "bg-nude text-ink-muted" : "bg-prune text-on-prune hover:opacity-90 active:scale-95",
          )}
        >
          <IconeEnvoyer />
        </button>
      </div>
      <div className="mx-auto mt-1 flex min-h-[16px] max-w-[720px] justify-between gap-3 px-3 text-[11px] text-ink-muted">
        <span className="hidden [@media(pointer:fine)]:inline">Entrée pour envoyer · Maj + Entrée pour aller à la ligne</span>
        {reste < 200 && <span className={cx("ml-auto tabular-nums", reste <= 20 && "text-alerte")}>{reste} caractères restants</span>}
      </div>
    </form>
  );
}

function BandeauBlocage({ conversation, onDebloquer }: { conversation: Conversation; onDebloquer: () => void }) {
  return (
    <div className="flex-none border-t border-line bg-raised px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3.5">
      <div className="mx-auto flex max-w-[720px] flex-wrap items-center gap-3 rounded-md bg-nude px-4 py-3">
        <span className="flex size-9 flex-none items-center justify-center rounded-full bg-raised text-ink-muted">
          <IconeBloquer taille={18} />
        </span>
        <p className="min-w-0 flex-1 text-small text-ink">
          {conversation.bloqueeParMoi
            ? `Vous avez bloqué cette conversation. ${conversation.nom} ne peut plus vous écrire.`
            : "Cette conversation est fermée : il n'est plus possible d'y envoyer de message."}
        </p>
        {conversation.bloqueeParMoi && (
          <button type="button" onClick={onDebloquer} className={cx(boutonSecondaire, "h-10 text-small")}>
            Débloquer
          </button>
        )}
      </div>
    </div>
  );
}
