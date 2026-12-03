import { Link } from "react-router";
import { cx } from "@/components/espace/EspaceUI";
import { BadgePromo } from "@/components/promotions/PrixPromo";
import { euros } from "@/lib/seo";
import { LIEUX, distanceKm, type ProAnnuaire } from "@/lib/marketplace";
import { IconeRepere } from "./HeroMarketplace";

const NOUVEAU_JOURS = 30;

type Props = {
  pro: ProAnnuaire;
  actif: boolean;
  depuis: { lat: number; lng: number } | null;
  onSurvol: (slug: string | null) => void;
  /** Montrer ce pro sur la carte. */
  onMontrer?: (slug: string) => void;
};

/** Fiche d'un pro dans les résultats : photos, lieu, spécialités, prix de départ. Toute la fiche mène à sa page. */
export function FicheAnnuaire({ pro, actif, depuis, onSurvol, onMontrer }: Props) {
  const nouveau = pro.creeLe ? Date.now() - Date.parse(pro.creeLe) < NOUVEAU_JOURS * 86_400_000 : false;
  const distance = depuis && pro.position ? distanceKm(depuis, pro.position) : null;
  const lieu = [pro.quartier && pro.quartier.toLowerCase() !== pro.ville.toLowerCase() ? pro.quartier : null, pro.ville].filter(Boolean).join(", ");
  const idTitre = `fiche-${pro.slug}`;

  return (
    <article
      aria-labelledby={idTitre}
      data-slug={pro.slug}
      onMouseEnter={() => onSurvol(pro.slug)}
      onMouseLeave={() => onSurvol(null)}
      className={cx(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-raised transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-22px_rgba(42,26,36,0.45)]",
        actif ? "border-prune ring-2 ring-prune/25" : "border-line",
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden" style={{ backgroundColor: pro.teinte }}>
        {pro.photos[0] ? (
          <>
            <img
              src={pro.photos[0]}
              alt={`Réalisation de ${pro.nomAtelier}`}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
            />
            {pro.photos[1] && (
              <img
                src={pro.photos[1]}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <span aria-hidden="true" className="absolute inset-0 flex items-end justify-center gap-3 pb-0">
            <span className="h-[46%] w-[13%] rounded-t-full bg-white/30" />
            <span className="h-[64%] w-[13%] rounded-t-full bg-white/45" />
            <span className="h-[54%] w-[13%] rounded-t-full bg-white/25" />
          </span>
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {pro.promo ? <BadgePromo promo={pro.promo} className="shadow-card" /> : <span />}
          {nouveau && <span className="rounded-full bg-raised/95 px-2.5 py-0.5 text-label font-semibold text-prune shadow-sm">Nouveau</span>}
        </div>
        {pro.photos.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
            {pro.photos.length} photos
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id={idTitre} className="min-w-0 font-display text-[19px] font-semibold leading-tight text-ink">
            <Link to={`/pros/${pro.slug}`} className="text-ink no-underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
              {pro.nomAtelier}
            </Link>
          </h3>
          {pro.prixMinCentimes > 0 && (
            <span className="whitespace-nowrap text-small text-ink-muted">
              dès <span className="font-semibold text-ink">{euros(pro.prixMinCentimes)}</span>
            </span>
          )}
        </div>
        <p className="mt-1 flex items-center gap-1.5 text-small text-ink-muted">
          <IconeRepere taille={15} />
          <span className="truncate">
            {[lieu, LIEUX[pro.typeLieu]].filter(Boolean).join(" · ")}
            {distance !== null && ` · ${distance < 1 ? "moins de 1" : Math.round(distance)} km`}
          </span>
        </p>
        {pro.description && <p className="mt-2 line-clamp-2 text-small text-ink">{pro.description}</p>}
        {pro.specialites.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Spécialités">
            {pro.specialites.slice(0, 3).map((s) => (
              <li key={s} className="rounded-full bg-prune-soft px-2.5 py-0.5 text-[12px] font-semibold text-prune">
                {s}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="text-small font-semibold text-prune">Voir la page et réserver</span>
          {onMontrer && pro.position && (
            <button
              type="button"
              onClick={() => onMontrer(pro.slug)}
              className="relative z-[1] inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] font-semibold text-ink transition-colors hover:border-prune hover:text-prune"
            >
              <IconeRepere taille={14} />
              Sur la carte<span className="sr-only"> : {pro.nomAtelier}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
