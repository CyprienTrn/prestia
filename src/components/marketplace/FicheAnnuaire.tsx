import { Link } from "react-router";
import { cx } from "@/components/espace/EspaceUI";
import { BadgePromo } from "@/components/promotions/PrixPromo";
import { euros } from "@/lib/seo";
import { estNouveau, libelleDistance, LIEUX, type ProAnnuaire } from "@/lib/marketplace";
import { IconeRepere } from "./HeroMarketplace";

type Props = {
  pro: ProAnnuaire;
  actif: boolean;
  /** Distance au point de référence (votre position ou la ville recherchée). */
  distanceKm?: number;
  onSurvol: (slug: string | null) => void;
  /** Montrer ce pro sur la carte (absent quand il n'y est pas encore placé). */
  onMontrer?: (slug: string) => void;
};

/** Fiche d'un pro dans les résultats : photos, lieu, spécialités, prix de départ. Toute la fiche mène à sa page. */
export function FicheAnnuaire({ pro, actif, distanceKm, onSurvol, onMontrer }: Props) {
  const nouveau = estNouveau(pro, new Date());
  const lieu = [
    [pro.quartier && pro.quartier.toLowerCase() !== pro.ville.toLowerCase() ? pro.quartier : null, pro.ville].filter(Boolean).join(", "),
    LIEUX[pro.typeLieu],
    distanceKm !== undefined ? libelleDistance(distanceKm) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const idTitre = `fiche-${pro.slug}`;

  return (
    <article
      aria-labelledby={idTitre}
      data-slug={pro.slug}
      onMouseEnter={() => onSurvol(pro.slug)}
      onMouseLeave={() => onSurvol(null)}
      className={cx(
        "group relative flex h-full flex-col overflow-hidden rounded-[20px] border bg-raised shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-22px_rgba(42,26,36,0.45)]",
        actif ? "border-prune ring-2 ring-prune/25" : "border-line",
      )}
    >
      <div className="relative aspect-[16/10] overflow-hidden" style={{ backgroundColor: pro.teinte }}>
        {pro.photos[0] ? (
          <>
            <img
              src={pro.photos[0]}
              alt={`Réalisation de ${pro.nomAtelier}`}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            {pro.photos[1] && (
              <img
                src={pro.photos[1]}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 [@media(hover:hover)]:group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <span aria-hidden="true" className="absolute inset-0 flex items-end justify-center gap-3">
            <span className="h-[46%] w-[12%] rounded-t-full bg-white/30" />
            <span className="h-[64%] w-[12%] rounded-t-full bg-white/45" />
            <span className="h-[54%] w-[12%] rounded-t-full bg-white/25" />
          </span>
        )}
        <div className="absolute inset-x-3 top-3 flex flex-wrap items-start gap-1.5">
          {pro.promo && <BadgePromo promo={pro.promo} className="shadow-card" />}
          {nouveau && <span className="rounded-full bg-raised px-2.5 py-0.5 text-label font-semibold text-prune shadow-card">Nouveau</span>}
        </div>
        {pro.nbPhotos > 1 && (
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-[12px] font-semibold text-white backdrop-blur">
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
              <circle cx="9" cy="10" r="1.75" />
              <path d="M20.5 16l-5-5-9 8.5" />
            </svg>
            {pro.nbPhotos} photos
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-4 pt-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id={idTitre} className="min-w-0 truncate font-display text-title-2 text-ink">
            <Link to={`/pros/${pro.slug}`} className="text-ink no-underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
              {pro.nomAtelier}
            </Link>
          </h3>
          {pro.prixMinCentimes > 0 && (
            <span className="flex-none whitespace-nowrap text-small text-ink-muted">
              dès <span className="font-semibold text-ink">{euros(pro.prixMinCentimes)}</span>
            </span>
          )}
        </div>
        {lieu && (
          <p className="mt-1 flex items-center gap-1 text-small text-ink-muted">
            <IconeRepere taille={14} />
            <span className="truncate">{lieu}</span>
          </p>
        )}
        {pro.description && <p className="mt-1.5 line-clamp-2 text-small text-ink">{pro.description}</p>}
        {pro.specialites.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Spécialités">
            {pro.specialites.slice(0, 3).map((s) => (
              <li key={s} className="rounded-full bg-prune-soft px-2.5 py-0.5 text-label font-semibold text-prune">
                {s}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-auto flex items-center gap-2 p-4 pt-3.5">
        {/* Repère visuel : toute la fiche est déjà un lien vers la page. */}
        <span aria-hidden="true" className="inline-flex h-11 flex-1 items-center justify-center rounded-md border border-line bg-raised px-4 font-semibold text-ink transition-colors group-hover:border-prune/40 group-hover:bg-prune-soft/50">
          Voir la page et réserver
        </span>
        {onMontrer && pro.position && (
          <button
            type="button"
            onClick={() => onMontrer(pro.slug)}
            className="relative z-[1] inline-flex h-11 flex-none items-center gap-1.5 rounded-md px-3.5 font-semibold text-prune transition-colors hover:bg-nude"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" />
              <path d="M9 4v14M15 6v14" />
            </svg>
            Carte<span className="sr-only"> : {pro.nomAtelier}</span>
          </button>
        )}
      </div>
    </article>
  );
}
