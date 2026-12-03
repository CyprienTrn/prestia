import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";
import { VISITES, astucesDe, type Astuce, type ModeVisite } from "@/lib/decouverte";
import { useDecouverte } from "@/hooks/useDecouverte";
import { Compagnon } from "./Compagnon";
import { Projecteur, trouverCible } from "./Projecteur";

const DELAI_BULLE = 900;

/**
 * Gloss reste en bas de l'écran sur toutes les pages de l'espace :
 * - en arrivant sur une page, une bulle présente une astuce encore jamais lue ;
 * - en le touchant : les astuces de la page, les visites guidées et le réglage des bulles.
 */
export function Astuces() {
  const { etat, astuceVue, commencer, regleAstucesAuto } = useDecouverte();
  const { pathname } = useLocation();
  const astuces = astucesDe(pathname);
  const nonLues = astuces.filter((a) => !etat.astucesVues.includes(a.id));
  const [vue, setVue] = useState<"ferme" | "bulle" | "menu">("ferme");
  const [montree, setMontree] = useState<Astuce | null>(null);
  // Pages où la bulle s'est déjà ouverte d'elle-même pendant cette session.
  const dejaProposees = useRef(new Set<string>());

  // Bulle automatique en arrivant sur une page qui a des astuces non lues.
  useEffect(() => {
    setVue("ferme");
    setMontree(null);
    if (!etat.astucesAuto || nonLues.length === 0 || dejaProposees.current.has(pathname)) return;
    const minuteur = window.setTimeout(() => {
      dejaProposees.current.add(pathname);
      setVue("bulle");
    }, DELAI_BULLE);
    return () => window.clearTimeout(minuteur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (vue === "ferme") return;
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setVue("ferme");
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [vue]);

  const montrer = (a: Astuce) => {
    astuceVue(a.id);
    setVue("ferme");
    setMontree(a);
  };
  const lancer = (mode: ModeVisite) => {
    setVue("ferme");
    commencer(mode);
  };

  const courante = nonLues[0];

  return createPortal(
    <div data-decouverte="">
      {montree && (
        <Projecteur cibles={montree.cibles} cle={`astuce-${montree.id}`} etiquette={`Astuce : ${montree.titre}`} onEchap={() => setMontree(null)}>
          <div className="flex items-start gap-3">
            <Compagnon humeur="montre" taille={56} decoratif className="flex-none" />
            <div>
              <h2 className="font-display text-title-2 leading-tight text-ink">{montree.titre}</h2>
              <p className="mt-1 text-ink">{montree.texte}</p>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={() => setMontree(null)} className="h-11 rounded-full bg-prune px-5 font-semibold text-on-prune hover:bg-prune-hover">
              Compris
            </button>
          </div>
        </Projecteur>
      )}

      <div className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-3 lg:bottom-6 lg:right-6">
        {vue === "bulle" && courante && (
          <section
            aria-label="Astuce de Gloss"
            className="w-[min(340px,calc(100vw-32px))] rounded-lg border border-line bg-raised p-4 shadow-card"
          >
            <p className="text-label uppercase tracking-[0.14em] text-prune">
              Astuce{nonLues.length > 1 ? ` · ${astuces.length - nonLues.length + 1} sur ${astuces.length}` : ""}
            </p>
            <h2 className="mt-1 font-semibold text-ink">{courante.titre}</h2>
            <p className="mt-1 text-small text-ink">{courante.texte}</p>
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  regleAstucesAuto(false);
                  setVue("ferme");
                }}
                className="mr-auto h-9 rounded-full px-2 text-small text-ink-muted hover:text-ink"
              >
                Ne plus afficher
              </button>
              {courante.cibles && trouverCible(courante.cibles) && (
                <button type="button" onClick={() => montrer(courante)} className="h-9 rounded-full border border-line px-3 text-small font-semibold text-ink hover:bg-nude">
                  Me montrer
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  astuceVue(courante.id);
                  if (nonLues.length <= 1) setVue("ferme");
                }}
                className="h-9 rounded-full bg-prune px-4 text-small font-semibold text-on-prune hover:bg-prune-hover"
              >
                {nonLues.length > 1 ? "Astuce suivante" : "Compris"}
              </button>
            </div>
          </section>
        )}

        {vue === "menu" && (
          <section aria-label="Gloss, votre compagnon" className="max-h-[min(70vh,560px)] w-[min(360px,calc(100vw-32px))] overflow-y-auto rounded-lg border border-line bg-raised shadow-card">
            <div className="flex items-center gap-3 border-b border-line bg-prune-soft px-4 py-3">
              <Compagnon humeur="explique" taille={44} decoratif className="flex-none" />
              <div>
                <p className="font-semibold text-ink">Que puis-je pour vous ?</p>
                <p className="text-small text-ink-muted">Astuces, visites guidées et aide</p>
              </div>
            </div>

            <div className="px-4 py-3">
              <h3 className="text-label uppercase tracking-[0.14em] text-ink-muted">Astuces de cette page</h3>
              {astuces.length === 0 ? (
                <p className="mt-2 text-small text-ink-muted">Pas d'astuce particulière ici.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {astuces.map((a) => {
                    const lue = etat.astucesVues.includes(a.id);
                    return (
                      <li key={a.id} className="rounded-md bg-surface p-3">
                        <p className="flex items-center gap-2 font-semibold text-ink">
                          {!lue && <span aria-hidden="true" className="size-2 flex-none rounded-full bg-[#E8836B]" />}
                          {a.titre}
                          {!lue && <span className="sr-only">(nouvelle)</span>}
                        </p>
                        <p className="mt-0.5 text-small text-ink">{a.texte}</p>
                        <div className="mt-2 flex gap-3">
                          {a.cibles && trouverCible(a.cibles) && (
                            <button type="button" onClick={() => montrer(a)} className="text-small font-semibold text-prune hover:underline">
                              Me montrer
                            </button>
                          )}
                          {!lue && (
                            <button type="button" onClick={() => astuceVue(a.id)} className="text-small font-semibold text-ink-muted hover:text-ink">
                              Marquer comme lue
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-t border-line px-4 py-3">
              <h3 className="text-label uppercase tracking-[0.14em] text-ink-muted">Visites guidées</h3>
              <div className="mt-2 grid gap-2">
                {(Object.keys(VISITES) as ModeVisite[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => lancer(mode)}
                    className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2.5 text-left hover:border-prune"
                  >
                    <span>
                      <span className="block font-semibold text-ink">{VISITES[mode].libelle}</span>
                      <span className="block text-small text-ink-muted">
                        {VISITES[mode].etapes.length} étapes · {VISITES[mode].duree}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-prune">
                      ›
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-line px-4 py-3">
              <h3 className="text-label uppercase tracking-[0.14em] text-ink-muted">Besoin d'aide ?</h3>
              <div className="mt-2 grid gap-2">
                <Link
                  to={`/espace/aide?type=probleme&page=${encodeURIComponent(pathname)}`}
                  onClick={() => setVue("ferme")}
                  className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2.5 no-underline hover:border-prune"
                >
                  <span>
                    <span className="block font-semibold text-ink">Signaler un problème ici</span>
                    <span className="block text-small text-ink-muted">Je transmets la page à l'équipe</span>
                  </span>
                  <span aria-hidden="true" className="text-prune">
                    ›
                  </span>
                </Link>
                <Link
                  to="/espace/aide"
                  onClick={() => setVue("ferme")}
                  className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2.5 no-underline hover:border-prune"
                >
                  <span>
                    <span className="block font-semibold text-ink">Aide et contact</span>
                    <span className="block text-small text-ink-muted">Questions fréquentes, écrire à l'équipe</span>
                  </span>
                  <span aria-hidden="true" className="text-prune">
                    ›
                  </span>
                </Link>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 border-t border-line px-4 py-3">
              <input type="checkbox" checked={etat.astucesAuto} onChange={(e) => regleAstucesAuto(e.target.checked)} className="mt-1 size-4 accent-[#7A2E4D]" />
              <span className="text-small text-ink">Me montrer une astuce en arrivant sur une page</span>
            </label>
          </section>
        )}

        <button
          type="button"
          aria-expanded={vue === "menu"}
          onClick={() => setVue(vue === "menu" ? "ferme" : "menu")}
          aria-label={`Gloss : astuces, visites guidées et aide${nonLues.length > 0 ? `, ${nonLues.length} astuce${nonLues.length > 1 ? "s" : ""} non lue${nonLues.length > 1 ? "s" : ""}` : ""}`}
          className="relative flex size-16 items-center justify-center rounded-full border border-line bg-raised shadow-card transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
        >
          <Compagnon humeur={vue === "ferme" ? "explique" : "salut"} taille={46} decoratif className="mt-1" />
          {nonLues.length > 0 && (
            <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-[#E8836B] text-[11px] font-semibold text-ink">
              {nonLues.length}
            </span>
          )}
        </button>
      </div>
    </div>,
    document.body,
  );
}
