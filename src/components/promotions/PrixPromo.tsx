import { cx } from "@/components/espace/EspaceUI";
import { formatPrix } from "@/lib/affichage";
import { libelleBadge, type PromoPrestation } from "@/lib/promotions";

type Promo = Pick<PromoPrestation, "prixInitialCentimes" | "motif" | "type" | "valeur" | "fin">;

/**
 * Prix d'une prestation : le prix à payer, précédé du prix habituel barré quand une promotion s'applique.
 * `format` : formateur de prix du module appelant (les deux formats du projet prennent des centimes).
 */
export function PrixPromo({
  prixCentimes,
  promo,
  format = formatPrix,
  className,
}: {
  prixCentimes: number;
  promo?: Promo | null;
  format?: (centimes: number) => string;
  className?: string;
}) {
  if (!promo) return <span className={cx("font-semibold tabular-nums", className)}>{format(prixCentimes)}</span>;
  return (
    <span className={cx("inline-flex flex-wrap items-baseline justify-end gap-x-1.5 tabular-nums", className)}>
      <s className="text-small font-normal text-ink-muted">
        <span className="sr-only">Prix habituel : </span>
        {format(promo.prixInitialCentimes)}
      </s>
      <span className="font-semibold text-ink">
        <span className="sr-only">Prix pendant l'offre : </span>
        {format(prixCentimes)}
      </span>
    </span>
  );
}

/** « Noël −20 % · jusqu'au 31 déc. » */
export function BadgePromo({ promo, court = false, className }: { promo: Omit<Promo, "prixInitialCentimes">; court?: boolean; className?: string }) {
  const texte = court ? `${promo.motif}` : libelleBadge(promo);
  return (
    <span
      data-promo=""
      className={cx("inline-flex max-w-full items-center gap-1 rounded-[10px] bg-corail px-2.5 py-0.5 text-label font-semibold text-ink", className)}
    >
      <IconeEtiquette />
      {/* Passe à la ligne plutôt que d'être tronqué : la date de fin doit rester lisible. */}
      <span className="min-w-0">{texte}</span>
    </span>
  );
}

function IconeEtiquette() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" />
    </svg>
  );
}
