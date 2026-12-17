import { cx } from "@/components/espace/EspaceUI";
import { LIEUX, TRIS, type Criteres, type LieuPro, type Tri } from "@/lib/marketplace";

function Puce({ actif, onClick, children, label }: { actif: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      aria-label={label}
      onClick={onClick}
      className={cx(
        "h-9 flex-none whitespace-nowrap rounded-full border px-3.5 text-small font-semibold transition-colors",
        actif ? "border-prune bg-prune text-on-prune" : "border-line bg-raised text-ink hover:border-prune/50",
      )}
    >
      {children}
    </button>
  );
}

const defile =
  "-mx-5 flex items-center gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden";

type Props = {
  criteres: Criteres;
  specialites: string[];
  onChange: (c: Partial<Pick<Criteres, "specialite" | "lieu" | "tri">>) => void;
  /** Le tri par distance n'a de sens qu'avec un point de référence (votre position, une ville). */
  avecPosition: boolean;
};

/**
 * Filtres des résultats, comme dans l'application : les spécialités sur une ligne,
 * le tri et le lieu sur une seconde. Les lignes défilent horizontalement sur téléphone.
 */
export function FiltresAnnuaire({ criteres, specialites, onChange, avecPosition }: Props) {
  const tris = (Object.entries(TRIS) as [Tri, string][]).filter(([t]) => t !== "distance" || avecPosition);
  const triActif = criteres.tri === "distance" && !avecPosition ? "recommandes" : criteres.tri;
  // Une spécialité venue d'un lien partagé reste proposée, même si plus aucun pro ne l'affiche.
  const liste = criteres.specialite && !specialites.includes(criteres.specialite) ? [criteres.specialite, ...specialites] : specialites;

  return (
    <div role="group" aria-label="Filtrer les professionnels" className="flex flex-col gap-2.5">
      <div className={defile}>
        <Puce actif={!criteres.specialite} onClick={() => onChange({ specialite: null })} label="Toutes les spécialités">
          Toutes
        </Puce>
        {liste.map((s) => (
          <Puce key={s} actif={criteres.specialite === s} onClick={() => onChange({ specialite: criteres.specialite === s ? null : s })}>
            {s}
          </Puce>
        ))}
      </div>

      <div className={defile}>
        {/* Tri : une pastille, avec la liste native du système (confortable sur téléphone). */}
        <label className="relative inline-flex h-9 flex-none items-center gap-1.5 rounded-full bg-nude pl-3 pr-2.5 text-small font-semibold text-prune transition-colors focus-within:ring-2 focus-within:ring-prune hover:bg-prune-soft">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          <span aria-hidden="true">{TRIS[triActif]}</span>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
          <select
            aria-label="Trier les professionnels"
            value={triActif}
            onChange={(e) => onChange({ tri: e.target.value as Tri })}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {tris.map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </label>
        <span aria-hidden="true" className="h-6 w-px flex-none bg-line" />
        {(Object.keys(LIEUX) as LieuPro[]).map((l) => (
          <Puce key={l} actif={criteres.lieu === l} onClick={() => onChange({ lieu: criteres.lieu === l ? null : l })}>
            {LIEUX[l]}
          </Puce>
        ))}
      </div>
    </div>
  );
}
