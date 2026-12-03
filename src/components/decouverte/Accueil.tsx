import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { VISITES, type ModeVisite } from "@/lib/decouverte";
import { useDecouverte } from "@/hooks/useDecouverte";
import { Compagnon } from "./Compagnon";

/** Première arrivée dans l'espace : Gloss se présente et propose une visite, complète ou express. */
export function Accueil() {
  const { commencer, plusTard } = useDecouverte();
  const premier = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    premier.current?.focus();
    const touche = (e: KeyboardEvent) => e.key === "Escape" && plusTard();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [plusTard]);

  return createPortal(
    <div data-decouverte="" className="fixed inset-0 z-[70] flex items-end justify-center bg-[rgba(42,26,36,0.55)] p-3 sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="titre-accueil-decouverte" className="relative w-full max-w-xl overflow-hidden rounded-lg bg-raised shadow-card">
        <div className="relative flex items-end gap-4 bg-prune-soft px-6 pb-4 pt-6 sm:px-8">
          <Compagnon humeur="salut" taille={104} className="-mb-6 flex-none" />
          <div className="pb-2">
            <p className="text-label uppercase tracking-[0.16em] text-prune">Bienvenue dans votre espace</p>
            <h2 id="titre-accueil-decouverte" className="mt-1 font-display text-title-1 leading-tight text-ink">
              Bonjour, je suis Gloss
            </h2>
          </div>
        </div>
        <div className="px-6 pb-6 pt-8 sm:px-8">
          <p className="text-ink">
            Je vous accompagne pour vos premiers pas sur Prestia. Je peux vous faire visiter votre espace : choisissez le rythme qui vous convient.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {(Object.keys(VISITES) as ModeVisite[]).map((mode, i) => {
              const v = VISITES[mode];
              return (
                <button
                  key={mode}
                  ref={i === 0 ? premier : undefined}
                  type="button"
                  onClick={() => commencer(mode)}
                  className="group flex flex-col items-start rounded-lg border-2 border-line bg-surface p-4 text-left transition-colors hover:border-prune focus-visible:border-prune focus-visible:outline-none"
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{v.libelle}</span>
                    <span className="flex-none whitespace-nowrap rounded-full bg-raised px-2 py-0.5 text-label text-ink-muted">{v.duree}</span>
                  </span>
                  <span className="mt-1 text-small text-ink-muted">{v.description}</span>
                  <span className="mt-3 text-small font-semibold text-prune group-hover:underline">
                    Commencer · {v.etapes.length} étapes
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-small text-ink-muted">Vous pourrez relancer la visite à tout moment en me touchant, en bas de l'écran.</p>
            <button type="button" onClick={plusTard} className="h-10 rounded-full px-3 text-small font-semibold text-ink-muted hover:bg-nude hover:text-ink">
              Plus tard
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
