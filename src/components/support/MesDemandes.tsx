import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { Badge } from "@/components/espace/EspaceUI";
import { formatDate } from "@/lib/affichage";
import { STATUTS } from "@/lib/support";
import { CLE_MES_DEMANDES, mesDemandes } from "@/lib/supportService";

/** Les demandes de la personne connectée, avec leur état et les réponses non lues. */
export function MesDemandes({ base, limite = 5 }: { base: string; limite?: number }) {
  const demandes = useQuery({ queryKey: CLE_MES_DEMANDES, queryFn: mesDemandes });

  return (
    <section aria-labelledby="titre-mes-demandes" className="rounded-lg border border-line bg-raised">
      <div className="border-b border-line px-5 py-4">
        <h2 id="titre-mes-demandes" className="font-semibold text-ink">
          Mes demandes
        </h2>
      </div>
      {demandes.isPending ? (
        <p className="px-5 py-4 text-small text-ink-muted">Chargement…</p>
      ) : demandes.isError ? (
        <p role="alert" className="px-5 py-4 text-small text-alerte">
          Vos demandes n'ont pas pu être chargées.
        </p>
      ) : demandes.data.length === 0 ? (
        <p className="px-5 py-4 text-small text-ink-muted">Aucune demande pour le moment.</p>
      ) : (
        <ul className="divide-y divide-line">
          {demandes.data.slice(0, limite).map((d) => (
            <li key={d.id}>
              <Link to={`${base}/demandes/${d.id}`} className="block px-5 py-3 no-underline hover:bg-surface">
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{d.sujet}</span>
                    <span className="block text-small text-ink-muted">
                      n° {d.numero} · {formatDate(d.creeLe)}
                    </span>
                  </span>
                  <span className="flex flex-none flex-col items-end gap-1">
                    <Badge ton={STATUTS[d.statut].ton}>{STATUTS[d.statut].libelle}</Badge>
                    {d.nonLue && (
                      <span className="flex items-center gap-1 text-label font-semibold text-prune">
                        <span aria-hidden="true" className="size-2 rounded-full bg-[#E8836B]" />
                        Nouvelle réponse
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
