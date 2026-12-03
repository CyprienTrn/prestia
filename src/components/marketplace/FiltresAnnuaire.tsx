import { cx } from "@/components/espace/EspaceUI";
import { LIEUX, type Criteres, type LieuPro, type Tri } from "@/lib/marketplace";

const TRIS: Array<{ valeur: Tri; libelle: string }> = [
  { valeur: "recommandes", libelle: "Recommandés" },
  { valeur: "prix", libelle: "Prix croissant" },
  { valeur: "distance", libelle: "Les plus proches" },
  { valeur: "nouveaux", libelle: "Nouveaux" },
];

function Puce({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={cx(
        "h-9 flex-none whitespace-nowrap rounded-full border px-3.5 text-small font-semibold transition-colors",
        actif ? "border-ink bg-ink text-white" : "border-line bg-raised text-ink hover:border-ink/40",
      )}
    >
      {children}
    </button>
  );
}

type Props = {
  criteres: Criteres;
  specialites: string[];
  onChange: (c: Partial<Criteres>) => void;
  /** La distance n'a de sens qu'avec la position du visiteur. */
  avecPosition: boolean;
};

/** Filtres des résultats : spécialité, lieu, tri. Défilent horizontalement sur téléphone. */
export function FiltresAnnuaire({ criteres, specialites, onChange, avecPosition }: Props) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div
        role="group"
        aria-label="Filtrer les professionnels"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        <Puce actif={!criteres.specialite} onClick={() => onChange({ specialite: null })}>
          Toutes
        </Puce>
        {specialites.map((s) => (
          <Puce key={s} actif={criteres.specialite === s} onClick={() => onChange({ specialite: criteres.specialite === s ? null : s })}>
            {s}
          </Puce>
        ))}
        <span aria-hidden="true" className="mx-1 w-px flex-none self-stretch bg-line" />
        {(Object.keys(LIEUX) as LieuPro[]).map((l) => (
          <Puce key={l} actif={criteres.lieu === l} onClick={() => onChange({ lieu: criteres.lieu === l ? null : l })}>
            {LIEUX[l]}
          </Puce>
        ))}
      </div>
      <label className="flex flex-none items-center gap-2 text-small text-ink-muted">
        Trier
        <select
          value={criteres.tri === "distance" && !avecPosition ? "recommandes" : criteres.tri}
          onChange={(e) => onChange({ tri: e.target.value as Tri })}
          className="h-9 rounded-full border border-line bg-raised px-3 pr-8 font-semibold text-ink"
        >
          {TRIS.filter((t) => t.valeur !== "distance" || avecPosition).map((t) => (
            <option key={t.valeur} value={t.valeur}>
              {t.libelle}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
