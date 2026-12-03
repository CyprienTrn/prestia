import { useEffect, useRef, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { useConversations } from "@/hooks/useMessagerie";
import type { RoleMessagerie } from "@/lib/messagerieService";
import { Discussion } from "@/components/messagerie/Discussion";
import { ListeConversations } from "@/components/messagerie/ListeConversations";
import { IconeMessage } from "@/components/messagerie/outils";

/**
 * `role` adapte les textes (liste vide, recherche) à la page : espace pro ou côté client.
 * Messagerie à deux volets sur ordinateur (liste + discussion), écran par écran sur mobile :
 * la discussion s'ouvre alors en plein écran, comme une application de messagerie.
 * L'identifiant de la conversation ouverte est dans l'adresse ({base}/:conversationId).
 */
export function Messagerie({ role, base }: { role: RoleMessagerie; base: string }) {
  const { conversationId } = useParams();
  const requete = useConversations();
  // Toutes les conversations du compte, quel que soit son rôle : un professionnel peut aussi
  // écrire à un autre professionnel en tant que client, et la pastille des non-lus compte tout.
  const conversations = requete.data ?? [];
  const active = conversations.find((c) => c.id === conversationId) ?? null;

  // Conversation tout juste ouverte depuis une page publique : la liste n'est peut-être pas à jour.
  const relance = useRef<string | null>(null);
  useEffect(() => {
    if (conversationId && !active && requete.isSuccess && !requete.isFetching && relance.current !== conversationId) {
      relance.current = conversationId;
      void requete.refetch();
    }
  }, [conversationId, active, requete]);

  return (
    <div className="flex min-h-0 lg:grid lg:h-full lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
      <aside
        aria-label="Conversations"
        className={cx("flex min-h-0 w-full flex-col bg-surface lg:border-r lg:border-line lg:bg-raised", conversationId && "hidden lg:flex")}
      >
        <ListeConversations
          role={role}
          base={base}
          conversations={conversations}
          activeId={conversationId}
          chargement={requete.isLoading}
          erreur={requete.isError}
          onReessayer={() => void requete.refetch()}
        />
      </aside>

      <section className={cx("min-h-0 min-w-0 flex-col", conversationId ? "flex" : "hidden lg:flex")}>
        {!conversationId ? (
          <Accueil role={role} vide={conversations.length === 0} />
        ) : active ? (
          <Discussion key={active.id} conversation={active} base={base} />
        ) : requete.isLoading || requete.isFetching || relance.current !== conversationId ? (
          <CadrePleinEcran>
            <p className="text-small text-ink-muted" role="status">
              Ouverture de la conversation…
            </p>
          </CadrePleinEcran>
        ) : (
          <CadrePleinEcran>
            <p className="font-display text-title-2 text-ink">Conversation introuvable</p>
            <p className="mt-1 max-w-xs text-small text-ink-muted">Elle a peut-être été supprimée, ou le lien est incomplet.</p>
            <Link to={base} className={cx(boutonSecondaire, "mt-5 no-underline")}>
              Retour aux messages
            </Link>
          </CadrePleinEcran>
        )}
      </section>
    </div>
  );
}

function CadrePleinEcran({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-surface px-6 text-center lg:static lg:z-auto lg:h-full">
      {children}
    </div>
  );
}

/** Volet de droite sur ordinateur, quand aucune conversation n'est ouverte. */
function Accueil({ role, vide }: { role: RoleMessagerie; vide: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-surface px-8 text-center">
      <div aria-hidden="true" className="relative mb-6 flex items-end gap-2.5">
        {[64, 92, 78].map((h, i) => (
          <span
            key={i}
            className={cx("w-8 rounded-t-full", i === 1 ? "bg-corail" : i === 2 ? "bg-prune-soft" : "bg-prune")}
            style={{ height: h }}
          />
        ))}
        <span className="absolute -right-10 -top-6 flex size-12 items-center justify-center rounded-[20px] rounded-bl-[6px] bg-raised text-prune shadow-card">
          <IconeMessage taille={22} />
        </span>
      </div>
      <p className="font-display text-title-2 text-ink">{vide ? "Rien pour l'instant" : "Choisissez une conversation"}</p>
      <p className="mt-1 max-w-xs text-small text-ink-muted">
        {role === "pro"
          ? "Les messages de vos clients arrivent ici en direct. Répondez quand vous le souhaitez."
          : "Retrouvez ici vos échanges avec les professionnels, et écrivez-leur depuis leur page."}
      </p>
    </div>
  );
}
