import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { VISITES } from "@/lib/decouverte";
import { useDecouverte } from "@/hooks/useDecouverte";
import { Compagnon } from "./Compagnon";
import { Projecteur } from "./Projecteur";

/** Visite guidée : Gloss ouvre chaque page et montre l'élément expliqué. */
export function Visite() {
  const { etat, allerA, quitter, terminer } = useDecouverte();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const suivant = useRef<HTMLButtonElement>(null);
  const visite = etat.mode ? VISITES[etat.mode] : null;
  const etapes = visite?.etapes ?? [];
  const etape = etapes[etat.etape];
  const derniere = etat.etape === etapes.length - 1;

  // Ouvre la page de l'étape.
  useEffect(() => {
    if (etape?.route && pathname !== etape.route) navigate(etape.route);
  }, [etape, pathname, navigate]);

  useEffect(() => {
    suivant.current?.focus({ preventScroll: true });
  }, [etat.etape]);

  // Flèches du clavier : étape précédente ou suivante.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && !derniere) allerA(etat.etape + 1);
      if (e.key === "ArrowLeft" && etat.etape > 0) allerA(etat.etape - 1);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [allerA, etat.etape, derniere]);

  if (!visite || !etape) return null;
  const progression = Math.round(((etat.etape + 1) / etapes.length) * 100);

  return (
    <Projecteur cibles={etape.cibles} cle={`${etat.mode}-${etat.etape}`} route={etape.route} etiquette={`${visite.libelle} : ${etape.titre}`} onEchap={quitter}>
      <div className="flex items-start gap-3">
        <Compagnon humeur={etape.humeur} taille={64} decoratif className="-ml-1 -mt-1 flex-none" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-label uppercase tracking-[0.14em] text-ink-muted">
              Étape {etat.etape + 1} sur {etapes.length}
            </p>
            <button type="button" onClick={quitter} className="-mr-2 -mt-1 h-8 rounded-full px-2.5 text-small text-ink-muted hover:bg-nude hover:text-ink">
              Quitter la visite
            </button>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-nude">
            <div className="h-full rounded-full bg-prune transition-all duration-300" style={{ width: `${progression}%` }} />
          </div>
          <h2 className="mt-3 font-display text-title-2 leading-tight text-ink">{etape.titre}</h2>
        </div>
      </div>
      <p aria-live="polite" className="mt-2 text-ink">
        {etape.texte}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {etat.etape > 0 && (
          <button type="button" onClick={() => allerA(etat.etape - 1)} className="h-11 rounded-full border border-line px-4 font-semibold text-ink hover:bg-nude">
            Précédent
          </button>
        )}
        {derniere && etape.action ? (
          <>
            <button type="button" onClick={terminer} className="h-11 rounded-full border border-line px-4 font-semibold text-ink hover:bg-nude">
              Terminer
            </button>
            <button
              ref={suivant}
              type="button"
              onClick={() => {
                terminer();
                navigate(etape.action!.vers);
              }}
              className="h-11 rounded-full bg-prune px-5 font-semibold text-on-prune hover:bg-prune-hover"
            >
              {etape.action.libelle}
            </button>
          </>
        ) : (
          <button
            ref={suivant}
            type="button"
            onClick={() => (derniere ? terminer() : allerA(etat.etape + 1))}
            className="h-11 rounded-full bg-prune px-5 font-semibold text-on-prune hover:bg-prune-hover"
          >
            {derniere ? "Terminer" : etat.etape === 0 ? "C'est parti" : "Suivant"}
          </button>
        )}
      </div>
    </Projecteur>
  );
}
