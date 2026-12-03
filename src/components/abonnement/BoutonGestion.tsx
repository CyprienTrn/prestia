import { useState } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { ErreurPaiement, gererAbonnement } from "@/lib/paiementService";

/**
 * « Gérer mon abonnement » : ouvre l'espace de gestion de Stripe (carte, factures, arrêt de l'abonnement).
 * Style au choix de la page : lien discret, bouton bordé ou bouton plein.
 */
export function BoutonGestion({
  style = "lien",
  libelle = "Gérer mon abonnement",
  className,
}: {
  style?: "lien" | "borde" | "plein" | "clair";
  libelle?: string;
  className?: string;
}) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function ouvrir() {
    setErreur(null);
    setEnCours(true);
    try {
      await gererAbonnement();
      // Le navigateur part chez Stripe : le bouton reste en attente jusque-là.
    } catch (e) {
      setEnCours(false);
      setErreur(e instanceof ErreurPaiement ? e.message : "L'espace de gestion n'a pas pu s'ouvrir. Réessayez dans un instant.");
    }
  }

  const classes = {
    lien: "rounded-sm font-semibold text-prune underline-offset-2 hover:underline",
    borde: "inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-full border border-line px-4 font-semibold text-ink transition-colors hover:bg-nude",
    plein: "inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-full bg-prune px-4 font-semibold text-on-prune hover:bg-prune-hover",
    clair: "inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-full border border-raised/30 px-4 font-semibold text-raised hover:bg-raised/10",
  }[style];

  return (
    <span className={cx("inline-flex flex-col", style !== "lien" && "w-full", className)}>
      <button
        type="button"
        onClick={ouvrir}
        disabled={enCours}
        className={cx(classes, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2 disabled:opacity-60")}
      >
        {enCours ? "Ouverture…" : libelle}
      </button>
      {erreur && (
        <span role="alert" className="mt-1 text-small text-alerte">
          {erreur}
        </span>
      )}
    </span>
  );
}
