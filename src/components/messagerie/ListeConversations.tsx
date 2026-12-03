import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { IconeCadenas, IconeRecherche, cx } from "@/components/espace/EspaceUI";
import type { Conversation, RoleMessagerie } from "@/lib/messagerieService";
import { normaliser } from "@/lib/affichage";
import { Avatar, IconeMessage, formatDateListe } from "@/components/messagerie/outils";
import { useSaisiesEnCours } from "@/hooks/useMessagerie";

type Filtre = "toutes" | "non-lues";

type ListeConversationsProps = {
  role: RoleMessagerie;
  base: string;
  conversations: Conversation[];
  activeId: string | undefined;
  chargement: boolean;
  erreur: boolean;
  onReessayer: () => void;
};

export function ListeConversations({ role, base, conversations, activeId, chargement, erreur, onReessayer }: ListeConversationsProps) {
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const nonLues = conversations.filter((c) => c.nonLus > 0).length;
  // Conversations où l'autre personne est en train d'écrire (signal en direct, rien en base).
  const saisies = useSaisiesEnCours(conversations);

  const visibles = useMemo(() => {
    const terme = normaliser(recherche.trim());
    return conversations.filter(
      (c) => (filtre === "toutes" || c.nonLus > 0) && (!terme || normaliser(c.nom).includes(terme)),
    );
  }, [conversations, recherche, filtre]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-3 pt-6 lg:pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-title-1 text-ink">Messages</h1>
          {nonLues > 0 && (
            <span className="text-small text-ink-muted">
              {nonLues} non lue{nonLues > 1 ? "s" : ""}
            </span>
          )}
        </div>

        {conversations.length > 0 && (
          <>
            <label className="relative mt-4 block">
              <span className="sr-only">Rechercher une conversation</span>
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink-muted">
                <IconeRecherche taille={18} />
              </span>
              <input
                type="search"
                value={recherche}
                onChange={(event) => setRecherche(event.target.value)}
                placeholder={role === "pro" ? "Rechercher un client" : "Rechercher un professionnel"}
                className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-ink placeholder:text-ink-muted focus:border-prune focus:outline-none focus:ring-2 focus:ring-prune-soft"
              />
            </label>
            <div className="mt-3 flex gap-2" role="group" aria-label="Filtrer les conversations">
              {(
                [
                  ["toutes", "Toutes"],
                  ["non-lues", nonLues ? `Non lues · ${nonLues}` : "Non lues"],
                ] as const
              ).map(([valeur, libelle]) => (
                <button
                  key={valeur}
                  type="button"
                  aria-pressed={filtre === valeur}
                  onClick={() => setFiltre(valeur)}
                  className={cx(
                    "h-8 rounded-full border px-3 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                    filtre === valeur
                      ? "border-prune/40 bg-prune-soft font-semibold text-prune"
                      : "border-line bg-raised text-ink hover:border-ink-muted",
                  )}
                >
                  {libelle}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {chargement ? (
          <SqueletteListe />
        ) : erreur ? (
          <div className="mx-2 mt-4 rounded-md border border-line bg-surface p-5 text-center">
            <p className="font-semibold text-ink">Vos messages n'ont pas pu être chargés.</p>
            <button type="button" onClick={onReessayer} className="mt-3 text-small font-semibold text-prune hover:underline">
              Réessayer
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <ListeVide role={role} />
        ) : visibles.length === 0 ? (
          <p className="px-4 py-10 text-center text-small text-ink-muted">
            {recherche ? `Aucune conversation ne correspond à « ${recherche.trim()} ».` : "Tout est lu. Bravo."}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {visibles.map((c) => (
              <li key={c.id}>
                <ElementConversation
                  conversation={c}
                  lien={`${base}/${c.id}`}
                  active={c.id === activeId}
                  autreRole={c.monRole !== role}
                  ecrit={saisies.has(c.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

type ElementProps = {
  conversation: Conversation;
  lien: string;
  active: boolean;
  /** Conversation où l'on n'a pas le rôle habituel de la page (ex. un pro qui écrit à un autre pro). */
  autreRole: boolean;
  /** L'autre personne est en train d'écrire. */
  ecrit: boolean;
};

function ElementConversation({ conversation: c, lien, active, autreRole, ecrit }: ElementProps) {
  const nonLu = c.nonLus > 0;
  const date = c.dernierMessageAt ?? c.createdAt;

  let apercu: ReactNode;
  if (ecrit) {
    apercu = <SaisieEnCours />;
  } else if (c.bloquee) {
    apercu = (
      <span className="inline-flex items-center gap-1">
        <IconeCadenas taille={14} />
        {c.bloqueeParMoi ? "Vous avez bloqué cette conversation" : "Conversation fermée"}
      </span>
    );
  } else if (!c.dernierMessageAt) {
    apercu = <span className="italic">Nouvelle conversation</span>;
  } else if (!c.apercu) {
    apercu = <span className="italic">Message supprimé</span>;
  } else {
    apercu = (
      <>
        {c.dernierAuteurEstMoi && <span className="text-ink-muted">Vous : </span>}
        {c.apercu}
      </>
    );
  }

  return (
    <Link
      to={lien}
      aria-current={active ? "page" : undefined}
      className={cx(
        "relative flex items-center gap-3 rounded-md px-3 py-3 no-underline transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-prune",
        active ? "bg-prune-soft" : "hover:bg-nude",
      )}
    >
      {active && <span aria-hidden="true" className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-prune" />}
      <Avatar nom={c.nom} url={c.avatarUrl} teinte={c.teinte} taille="l" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className={cx("truncate text-ink", nonLu ? "font-semibold" : "font-medium")}>{c.nom}</span>
            {autreRole && (
              <span className="flex-none rounded-full bg-nude px-2 py-0.5 text-[11px] text-ink-muted">
                {c.monRole === "client" ? "Vous êtes client" : "Votre client"}
              </span>
            )}
          </span>
          <time
            dateTime={date}
            className={cx("flex-none text-[12px] tabular-nums", nonLu ? "font-semibold text-prune" : "text-ink-muted")}
          >
            {formatDateListe(date)}
          </time>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span className={cx("truncate text-small", ecrit ? "text-prune" : nonLu ? "font-semibold text-ink" : "text-ink-muted")}>
            {apercu}
          </span>
          {nonLu && (
            <span className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-prune px-1.5 text-[11px] font-semibold tabular-nums text-on-prune">
              {c.nonLus > 99 ? "99+" : c.nonLus}
              <span className="sr-only"> message{c.nonLus > 1 ? "s" : ""} non lu{c.nonLus > 1 ? "s" : ""}</span>
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

/** « écrit… » à la place de l'aperçu, avec les trois capsules qui sautillent (comme dans la discussion). */
function SaisieEnCours() {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold" role="status">
      <span aria-hidden="true" className="flex h-2.5 items-end gap-[3px]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-2 w-1 animate-bounce rounded-t-full bg-prune/70 motion-reduce:animate-none"
            style={{ animationDelay: `${i * 160}ms`, animationDuration: "900ms" }}
          />
        ))}
      </span>
      écrit…
    </span>
  );
}

function ListeVide({ role }: { role: RoleMessagerie }) {
  return (
    <div className="mx-2 mt-2 overflow-hidden rounded-lg bg-nude px-5 pb-0 pt-6 text-center">
      <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-raised text-prune">
        <IconeMessage />
      </span>
      <p className="mt-3 font-display text-title-2 text-ink">Aucune conversation</p>
      <p className="mx-auto mt-1 max-w-[260px] text-small text-ink-muted">
        {role === "pro"
          ? "Vos clients peuvent vous écrire depuis votre page publique. Leurs messages arriveront ici."
          : "Une question avant de réserver ? Écrivez à un professionnel depuis sa page."}
      </p>
      {role === "client" && (
        <Link to="/" className="mt-4 inline-flex h-10 items-center rounded-full bg-raised px-4 text-small font-semibold text-ink no-underline shadow-card hover:bg-surface">
          Trouver un professionnel
        </Link>
      )}
      <div aria-hidden="true" className="mt-6 flex items-end justify-center gap-2">
        {[38, 56, 46, 30].map((h, i) => (
          <span
            key={i}
            className={cx("w-5 rounded-t-full", i === 1 ? "bg-corail" : i === 3 ? "bg-prune-soft" : "bg-prune")}
            style={{ height: h }}
          />
        ))}
      </div>
    </div>
  );
}

function SqueletteListe() {
  return (
    <ul aria-label="Chargement des conversations" className="space-y-1 px-1">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex animate-pulse items-center gap-3 px-2 py-3 motion-reduce:animate-none">
          <span className="size-12 flex-none rounded-b-[10px] rounded-t-full bg-nude" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-1/2 rounded-full bg-nude" />
            <span className="block h-3 w-4/5 rounded-full bg-nude/70" />
          </span>
        </li>
      ))}
    </ul>
  );
}
