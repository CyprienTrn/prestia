import { useId, type ReactNode } from "react";
import { cx } from "@/components/espace/EspaceUI";
import type { RealisationPublique } from "@/lib/pagePubliqueService";
import { BoutonAjoutPhoto, useAjoutPhoto } from "@/components/signature/ajoutPhoto";

/** Choix exclusif en pastilles (role radiogroup). */
export function Segments<T extends string>({
  libelle,
  options,
  valeur,
  onChange,
}: {
  libelle: string;
  options: ReadonlyArray<{ valeur: T; libelle: string; apercu?: ReactNode }>;
  valeur: T;
  onChange: (valeur: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-small font-semibold text-ink">
        {libelle}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const actif = o.valeur === valeur;
          return (
            <button
              key={o.valeur}
              type="button"
              role="radio"
              aria-checked={actif}
              onClick={() => onChange(o.valeur)}
              className={cx(
                "inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-small transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                actif ? "border-prune bg-prune-soft font-semibold text-prune" : "border-line bg-raised text-ink hover:border-ink-muted",
              )}
            >
              {o.apercu}
              {o.libelle}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Choix d'une photo parmi les réalisations, ou « automatique » (la première à la une). */
export function ChoixPhoto({
  libelle,
  realisations,
  valeur,
  onChange,
}: {
  libelle: string;
  realisations: RealisationPublique[];
  valeur: string | null;
  onChange: (id: string | null) => void;
}) {
  const id = useId();
  const peutAjouter = !!useAjoutPhoto();
  if (realisations.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-small font-semibold text-ink">{libelle}</span>
        <BoutonAjoutPhoto forme="bandeau" onAjoutee={(r) => onChange(r.id)} />
        <p className="text-small text-ink-muted">
          {peutAjouter
            ? "La photo rejoint aussi votre portfolio."
            : "Ajoutez des photos à votre portfolio pour les utiliser ici."}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-small font-semibold text-ink">
        {libelle}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-4 gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={valeur === null}
          onClick={() => onChange(null)}
          className={cx(
            "flex aspect-square items-center justify-center rounded-md border-2 p-1 text-center text-[11px] font-semibold leading-tight",
            valeur === null ? "border-prune bg-prune-soft text-prune" : "border-line bg-surface text-ink-muted hover:border-ink-muted",
          )}
        >
          Automatique
        </button>
        <BoutonAjoutPhoto onAjoutee={(r) => onChange(r.id)} />
        {realisations.slice(0, peutAjouter ? 10 : 11).map((r, i) => {
          const actif = valeur === r.id;
          return (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={actif}
              aria-label={r.legende || `Photo ${i + 1}`}
              onClick={() => onChange(r.id)}
              className={cx("aspect-square overflow-hidden rounded-md border-2", actif ? "border-prune" : "border-transparent hover:border-line")}
              style={{ backgroundColor: r.couleur }}
            >
              <img src={r.urlVignette || r.url} alt="" className="h-full w-full object-cover" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Pied d'un bloc d'édition : actions discrètes alignées à droite. */
export function ActionsBloc({ children }: { children: ReactNode }) {
  return <div className="mt-4 flex flex-wrap items-center justify-end gap-1 border-t border-line pt-3">{children}</div>;
}

export const boutonTexte = cx(
  "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small font-semibold text-ink-muted transition-colors",
  "hover:bg-nude hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
);
