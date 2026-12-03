import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { cx } from "@/components/espace/EspaceUI";
import { useAuth } from "@/hooks/useAuth";
import { clesMessagerie } from "@/hooks/useMessagerie";
import { ouvrirConversation } from "@/lib/messagerieService";
import { IconeMessage } from "@/components/messagerie/outils";

type Variante = "rond" | "barre" | "lien";

/**
 * « Écrire » depuis la page publique : ouvre (ou retrouve) la conversation puis y amène le client.
 * Sans compte, elle passe d'abord par la connexion, qui la renvoie ici.
 */
export function BoutonEcrire({
  proId,
  nom,
  variante,
  className,
  infobulle = "dessous",
}: {
  proId: string;
  nom: string;
  variante: Variante;
  className?: string;
  /** Où afficher un éventuel message d'erreur : sous le bouton, ou au-dessus (barre collée en bas). */
  infobulle?: "dessous" | "dessus";
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function ecrire() {
    if (!user) {
      navigate("/login", { state: { from: location, raison: "messagerie" } });
      return;
    }
    setEnCours(true);
    try {
      const id = await ouvrirConversation(proId);
      await queryClient.invalidateQueries({ queryKey: clesMessagerie.conversations });
      navigate(`/messages/${id}`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "La conversation n'a pas pu s'ouvrir.");
      setTimeout(() => setMessage(null), 4000);
    } finally {
      setEnCours(false);
    }
  }

  const libelle = `Écrire à ${nom}`;
  const anneau = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte,#7A2E4D)]";

  return (
    <span className={cx("relative inline-flex", variante === "lien" && "flex", className)}>
      {variante === "rond" ? (
        <button
          type="button"
          onClick={ecrire}
          disabled={enCours}
          aria-label={libelle}
          title={libelle}
          className={cx(
            "flex h-11 w-11 items-center justify-center rounded-full bg-raised text-ink shadow-card transition-transform hover:-translate-y-0.5 disabled:opacity-60",
            anneau,
          )}
        >
          <IconeMessage />
        </button>
      ) : variante === "barre" ? (
        <button
          type="button"
          onClick={ecrire}
          disabled={enCours}
          className={cx(
            "inline-flex h-10 items-center gap-2 rounded-md border border-line bg-raised px-3.5 text-small font-semibold text-ink transition-colors hover:bg-nude disabled:opacity-60",
            anneau,
          )}
        >
          <IconeMessage taille={18} />
          {enCours ? "Ouverture…" : "Écrire"}
        </button>
      ) : (
        <button
          type="button"
          onClick={ecrire}
          disabled={enCours}
          className={cx(
            "inline-flex w-full items-center justify-center gap-2 rounded-md py-2 text-small font-semibold text-ink transition-colors hover:text-[color:var(--teinte,#7A2E4D)] disabled:opacity-60",
            anneau,
          )}
        >
          <IconeMessage taille={18} />
          {enCours ? "Ouverture…" : "Une question ? Écrire avant de réserver"}
        </button>
      )}
      {message && (
        <span
          role="status"
          className={cx(
            "absolute z-40 w-max max-w-[260px] rounded-md bg-ink px-3 py-2 text-left text-small text-raised shadow-card",
            infobulle === "dessus" ? "bottom-[calc(100%+8px)] left-0" : "right-0 top-[calc(100%+8px)]",
          )}
        >
          {message}
        </span>
      )}
    </span>
  );
}
