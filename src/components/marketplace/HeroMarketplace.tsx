import { useState, type FormEvent } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { MOT_SYMBOLE } from "@/lib/marque";
import { euros } from "@/lib/seo";
import type { ProAnnuaire } from "@/lib/marketplace";

export function IconeRepere({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

export function IconeCible({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

/** Goutte de la marque, en décor. */
function Goutte({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="336 -2 30 40" className={className}>
      <path fill="currentColor" d={MOT_SYMBOLE.goutte} />
    </svg>
  );
}

type Props = {
  pros: ProAnnuaire[];
  /** Texte de la recherche en cours. */
  texte: string;
  onRechercher: (texte: string) => void;
  onAutourDeMoi: () => void;
  localisation: "repos" | "recherche" | "refusee";
  villes: Array<{ nom: string; nombre: number }>;
};

/**
 * Accueil de la marketplace : promesse, recherche (ville, code postal ou nom, « Autour de moi »),
 * raccourcis vers les villes, et un collage de vraies réalisations des pros.
 */
export function HeroMarketplace({ pros, texte, onRechercher, onAutourDeMoi, localisation, villes }: Props) {
  const [saisie, setSaisie] = useState(texte);
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    onRechercher(saisie.trim());
  };
  const nbVilles = new Set(pros.map((p) => p.ville.toLowerCase()).filter(Boolean)).size;
  // Collage : les pros qui ont des photos, les pages les plus fournies d'abord.
  const vitrines = [...pros].filter((p) => p.photos.length > 0).sort((a, b) => b.photos.length - a.photos.length).slice(0, 3);
  const vedette = vitrines[0] ?? pros[0];

  return (
    <section className="relative isolate overflow-hidden bg-surface">
      {/* Halos de couleur */}
      <div aria-hidden="true" className="absolute -left-40 -top-40 -z-10 size-[520px] rounded-full bg-prune-soft/70 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-32 top-24 -z-10 size-[420px] rounded-full bg-corail/15 blur-3xl" />

      <div className="mx-auto grid max-w-[1320px] items-center gap-10 px-4 pb-12 pt-8 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-20 lg:pt-14">
        <div className="min-w-0">
          {pros.length > 0 && (
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-raised/80 px-3 py-1.5 text-label font-semibold uppercase tracking-[0.14em] text-prune shadow-sm backdrop-blur">
              <Goutte className="h-3.5 text-corail" />
              {pros.length} professionnel{pros.length > 1 ? "s" : ""}
              {nbVilles > 0 && ` · ${nbVilles} ville${nbVilles > 1 ? "s" : ""}`}
            </p>
          )}
          <h1 className="mt-5 max-w-[640px] font-display text-[40px] font-semibold leading-[1.08] tracking-[-0.025em] text-ink sm:text-[54px] lg:text-[62px]">
            Des ongles qui vous ressemblent, <span className="italic text-prune">près de chez vous</span>
          </h1>
          <p className="mt-5 max-w-[540px] text-body-lg text-ink-muted">
            Trouvez un prothésiste ongulaire indépendant : ses réalisations, ses tarifs et ses créneaux libres. Vous réservez en ligne, sans créer de compte.
          </p>

          <form role="search" aria-label="Rechercher un professionnel" onSubmit={soumettre} className="mt-7 max-w-[640px]">
            <div className="flex flex-col gap-2 rounded-2xl border border-line bg-raised p-2 shadow-[0_18px_50px_-20px_rgba(122,46,77,0.35)] sm:flex-row sm:items-center">
              <label className="flex min-w-0 flex-1 items-center gap-2.5 px-3 text-ink-muted">
                <IconeRepere />
                <span className="sr-only">Ville, code postal ou nom du salon</span>
                <input
                  type="search"
                  value={saisie}
                  onChange={(e) => setSaisie(e.target.value)}
                  placeholder="Ville, code postal ou nom du salon"
                  autoComplete="address-level2"
                  className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onAutourDeMoi}
                  disabled={localisation === "recherche"}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-small font-semibold text-ink transition-colors hover:bg-surface disabled:opacity-60 sm:flex-none"
                >
                  <IconeCible />
                  {localisation === "recherche" ? "Localisation…" : "Autour de moi"}
                </button>
                <button type="submit" className="inline-flex h-12 flex-1 items-center justify-center rounded-xl bg-prune px-6 font-semibold text-on-prune transition-colors hover:bg-prune-hover sm:flex-none">
                  Rechercher
                </button>
              </div>
            </div>
            {localisation === "refusee" && (
              <p role="status" className="mt-2 px-2 text-small text-ink-muted">
                Position indisponible : autorisez la localisation dans votre navigateur, ou indiquez votre ville.
              </p>
            )}
          </form>

          {villes.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 px-1">
              <span className="text-small text-ink-muted">Populaires :</span>
              {villes.map((v) => (
                <button
                  key={v.nom}
                  type="button"
                  onClick={() => {
                    setSaisie(v.nom);
                    onRechercher(v.nom);
                  }}
                  className="rounded-full border border-line bg-raised/70 px-3 py-1 text-small font-semibold text-ink transition-colors hover:border-prune hover:text-prune"
                >
                  {v.nom}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Collage de réalisations */}
        <div aria-hidden="true" className="relative mx-auto hidden h-[440px] w-full max-w-[520px] sm:block lg:h-[520px]">
          <Goutte className="absolute -right-2 top-0 h-36 rotate-12 text-corail/25" />
          {[0, 1, 2].map((i) => {
            const p = vitrines[i];
            const places = [
              "left-[4%] top-[18%] h-[62%] w-[32%]",
              "left-[36%] top-[4%] h-[78%] w-[34%]",
              "left-[68%] top-[26%] h-[58%] w-[29%]",
            ];
            const teintes = ["#E9D3DD", "#7A2E4D", "#E07A63"];
            return (
              <div
                key={i}
                className={cx("absolute overflow-hidden rounded-t-full rounded-b-[28px] border-4 border-raised shadow-[0_24px_50px_-18px_rgba(42,26,36,0.45)]", places[i])}
                style={{ backgroundColor: p?.teinte ?? teintes[i] }}
              >
                {p?.photos[0] ? (
                  <img src={p.photos[0]} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-x-[22%] bottom-0 top-[30%] rounded-t-full bg-white/25" />
                )}
              </div>
            );
          })}

          {vedette && (
            <div className="absolute bottom-[6%] left-0 flex items-center gap-3 rounded-2xl border border-line bg-raised/95 py-2.5 pl-2.5 pr-4 shadow-card backdrop-blur">
              <span className="size-11 overflow-hidden rounded-full" style={{ backgroundColor: vedette.teinte }}>
                {vedette.photos[0] && <img src={vedette.photos[0]} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className="leading-tight">
                <span className="block font-display text-[15px] font-semibold text-ink">{vedette.nomAtelier}</span>
                <span className="block text-[12px] text-ink-muted">
                  {[vedette.ville, vedette.prixMinCentimes ? `dès ${euros(vedette.prixMinCentimes)}` : ""].filter(Boolean).join(" · ")}
                </span>
              </span>
            </div>
          )}
          <div className="absolute right-0 top-[8%] flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-[12px] font-semibold text-white shadow-card">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            Réservation sans compte
          </div>
        </div>
      </div>
    </section>
  );
}
