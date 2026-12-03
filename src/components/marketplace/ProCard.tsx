import { Link } from "react-router";
import { NailPhoto } from "@/components/ui/NailPhoto";
import { buttonClasses } from "@/components/ui/button-classes";
import { formatPrix } from "@/lib/format";
import { prixMinimum } from "@/lib/supabaseService";
import { BadgePromo } from "@/components/promotions/PrixPromo";
import type { Pro } from "@/lib/types";

export function ProCard({ pro }: { pro: Pro }) {
  // Promotion la plus forte de la carte, mise en avant sur la photo.
  const promo = pro.prestations
    .flatMap((p) => (p.promo ? [{ ...p.promo, remise: p.promo.prixInitialCentimes - p.prix }] : []))
    .sort((a, b) => b.remise - a.remise)[0];
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-line bg-raised">
      <div className="relative">
        <NailPhoto teinte={pro.teinte} label={`Réalisation de ${pro.nom}`} variant="lg" className="h-40" />
        {promo && <BadgePromo className="absolute left-3 top-3 max-w-[calc(100%-24px)] shadow-card" promo={promo} />}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-body-lg font-semibold">{pro.nom}</h3>
          <span className="whitespace-nowrap text-small text-ink-muted">dès {formatPrix(prixMinimum(pro.prestations))}</span>
        </div>
        <p className="text-small text-ink-muted">
          {pro.zone} · {pro.specialites.join(", ")}
        </p>
        <p className="mt-2 text-small font-semibold text-sauge">
          <span aria-hidden="true">● </span>Prochain créneau : {pro.prochainCreneauLabel}
        </p>
        <div className="mt-auto pt-3">
          <Link to={`/pros/${pro.slug}`} className={buttonClasses("secondary", "md", "w-full")}>
            Voir la page et réserver
          </Link>
        </div>
      </div>
    </article>
  );
}
