import { Link, useParams } from "react-router";
import { PrestationPicker } from "@/components/pro/PrestationPicker";
import { ShareButton } from "@/components/pro/ShareButton";
import { Icon } from "@/components/ui/Icon";
import { NailPhoto } from "@/components/ui/NailPhoto";
import { Badge } from "@/components/ui/Pill";
import { useTitle } from "@/hooks/useTitle";
import { getPro } from "@/lib/supabaseService";
import { NotFoundPage } from "./NotFoundPage";
import { useQuery } from "@tanstack/react-query";
import { PageLoader } from "@/components/ui/PageLoader";

/** Page publique d'un professionnel (pensée mobile d'abord). */
export function ProPublicPage() {
  const { slug = "" } = useParams();
  const { data: pro, isLoading, error } = useQuery({
    queryKey: ["pro", slug],
    queryFn: () => getPro(slug),
    enabled: !!slug,
  });

  useTitle(pro ? `${pro.nom} — ${pro.metier} à ${pro.zone}` : undefined);

  if (isLoading) {
    return <PageLoader variant="public" />;
  }

  if (error || !pro) return <NotFoundPage />;

  return (
    <main className="mx-auto max-w-2xl pb-32">
      {/* Bandeau */}
      <div className="relative h-[168px] overflow-hidden bg-nude sm:rounded-b-lg">
        <div aria-hidden="true" className="absolute bottom-0 right-6 flex items-end gap-2.5">
          <span className="h-[84px] w-[26px] rounded-t-full bg-prune" />
          <span className="h-[112px] w-[26px] rounded-t-full bg-corail" />
          <span className="h-[100px] w-[26px] rounded-t-full bg-prune" />
          <span className="h-[72px] w-[26px] rounded-t-full bg-prune-soft" />
        </div>
        <div className="absolute inset-x-4 top-4 flex justify-between">
          <Link
            to="/"
            aria-label="Retour à la recherche"
            className="inline-flex size-11 items-center justify-center rounded-full bg-raised text-ink"
          >
            <Icon name="chevronLeft" />
          </Link>
          <ShareButton titre={pro.nom} />
        </div>
      </div>

      {/* Identité */}
      <div className="relative -mt-10 px-4">
        <div className="flex size-20 items-center justify-center rounded-full border-4 border-surface bg-prune-soft font-display text-[28px] font-semibold text-prune">
          {pro.initiale}
        </div>
        <h1 className="mt-3 font-display text-title-1">{pro.nom}</h1>
        <p className="mt-1 text-ink-muted">
          {pro.metier} · {pro.zone}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge>{pro.lieu === "salon" ? "Au salon" : "À domicile"}</Badge>
          {pro.specialites.map((s) => (
            <Badge key={s}>{s}</Badge>
          ))}
          <Badge tone="sauge">
            <span aria-hidden="true">●</span> Prochain créneau : {pro.prochainCreneauLabel}
          </Badge>
        </div>
        <p className="mt-4">{pro.bio}</p>
      </div>

      {/* Navigation dans la page */}
      <nav aria-label="Sections de la page" className="mt-6 flex gap-2 px-4">
        <a href="#prestations" className="inline-flex h-10 items-center rounded-full bg-ink px-4 font-semibold text-white no-underline">
          Prestations
        </a>
        <a href="#realisations" className="inline-flex h-10 items-center rounded-full border border-line bg-raised px-4 no-underline hover:bg-nude">
          Réalisations
        </a>
        <a href="#infos" className="inline-flex h-10 items-center rounded-full border border-line bg-raised px-4 no-underline hover:bg-nude">
          Infos
        </a>
      </nav>

      <section id="prestations" aria-labelledby="titre-prestations" className="mt-6 scroll-mt-4 px-4">
        <h2 id="titre-prestations" className="font-display text-title-2">
          Prestations
        </h2>
        <PrestationPicker pro={pro} />
      </section>

      <section id="realisations" aria-labelledby="titre-realisations" className="mt-8 scroll-mt-4 px-4">
        <div className="flex items-baseline justify-between">
          <h2 id="titre-realisations" className="font-display text-title-2">
            Réalisations
          </h2>
          <a href="#realisations" className="text-small font-semibold text-prune">
            Tout voir
          </a>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[...pro.realisations].sort((a, b) => Number(b.aLaUne) - Number(a.aLaUne)).map((r) => (
            <NailPhoto key={r.id} teinte={r.teinte} imageUrl={r.imageUrl} label={r.legende} nouveau={r.nouveau} className="aspect-square rounded-lg" />
          ))}
        </div>
      </section>

      <section id="infos" aria-labelledby="titre-infos" className="mt-8 scroll-mt-4 px-4">
        <h2 id="titre-infos" className="font-display text-title-2">
          Infos pratiques
        </h2>
        <dl className="mt-3 flex flex-col gap-2 rounded-md border border-line bg-raised p-4 text-small">
          <div className="flex gap-2">
            <dt className="text-ink-muted">Lieu</dt>
            <dd>· {pro.zone} — adresse exacte envoyée à la confirmation</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-ink-muted">Horaires</dt>
            <dd>· {pro.horairesLabel}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-ink-muted">Annulation</dt>
            <dd>· {pro.politiqueAnnulation}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
