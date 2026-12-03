import { cx } from "@/components/espace/EspaceUI";
import type { PrixAffiche } from "@/lib/abonnement";
import { euros } from "@/lib/paiement";

/**
 * Prix d'une formule : le prix payé, et le prix habituel barré quand une offre est en cours.
 * Les lecteurs d'écran entendent « 19 €, au lieu de 29 € ».
 */
export function Prix({
  prix,
  unite,
  taille = "grand",
  clair = false,
  className,
}: {
  prix: PrixAffiche;
  unite?: string;
  taille?: "grand" | "moyen";
  clair?: boolean;
  className?: string;
}) {
  const reduit = prix.prixCentimes < prix.baseCentimes;
  return (
    <span className={cx("inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)} data-prix-offre={reduit ? "" : undefined}>
      <span className={cx("font-display leading-none", taille === "grand" ? "text-[44px]" : "text-title-1")}>{euros(prix.prixCentimes)}</span>
      {reduit && (
        <s className={cx("text-body-lg decoration-2", clair ? "text-raised/60 decoration-corail" : "text-ink-muted decoration-prune/60")}>
          <span className="sr-only">au lieu de </span>
          {euros(prix.baseCentimes)}
        </s>
      )}
      {unite && <span className={cx("text-small", clair ? "text-raised/80" : "text-ink-muted")}>{unite}</span>}
    </span>
  );
}
