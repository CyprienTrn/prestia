import { useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatDuree, formatPrix } from "@/lib/format";
import type { Pro } from "@/lib/types";

/** Choix de la prestation + barre d'action fixée en bas d'écran. */
export function PrestationPicker({ pro }: { pro: Pro }) {
  const [choix, setChoix] = useState(pro.prestations[0]?.id);
  const selection = pro.prestations.find((p) => p.id === choix);

  return (
    <>
      <fieldset className="mt-4 flex flex-col gap-2">
        <legend className="sr-only">Choisissez une prestation</legend>
        {pro.prestations.map((p) => {
          const actif = p.id === choix;
          return (
            <label
              key={p.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md bg-raised p-4 transition-colors",
                actif ? "border-2 border-prune" : "border border-line hover:border-ink-muted",
              )}
            >
              <input
                type="radio"
                name="prestation"
                value={p.id}
                checked={actif}
                onChange={() => setChoix(p.id)}
                className="size-5 shrink-0 accent-prune"
              />
              <span className="flex-1">
                <span className="block font-semibold">{p.nom}</span>
                <span className="block text-small text-ink-muted">
                  {formatDuree(p.dureeMin)}
                  {p.description && ` · ${p.description}`}
                </span>
              </span>
              <span className="font-semibold tabular-nums">{formatPrix(p.prix)}</span>
            </label>
          );
        })}
        {pro.options.map((o) => (
          <div key={o.id} className="flex items-center gap-3 rounded-md bg-prune-soft px-4 py-3">
            <span className="flex-1 text-small">{o.nom} · ajoutée à l&apos;étape suivante</span>
            <span className="text-small font-semibold">{o.prixLabel}</span>
          </div>
        ))}
      </fieldset>

      {selection && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-raised">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-7 pt-3 sm:pb-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-small text-ink-muted">
                {selection.nom} · {formatDuree(selection.dureeMin)}
              </p>
              <p className="font-semibold tabular-nums">{formatPrix(selection.prix)}</p>
            </div>
            <ButtonLink to={`/pros/${pro.slug}/reserver?prestation=${selection.id}`} size="lg">
              Choisir un créneau
            </ButtonLink>
          </div>
        </div>
      )}
    </>
  );
}
