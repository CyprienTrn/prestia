import { useState, type FormEvent } from "react";
import { cx } from "@/components/espace/EspaceUI";
import { MOT_SYMBOLE } from "@/lib/marque";
import { euros } from "@/lib/seo";
import type { ProAnnuaire } from "@/lib/marketplace";

export function IconeRepere({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

export function IconeCible({ taille = 18 }: { taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="flex-none">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

/** Goutte de la marque, en décor. */
export function Goutte({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="336 -2 30 40" className={className}>
      <path fill="currentColor" d={MOT_SYMBOLE.goutte} />
    </svg>
  );
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const TEINTES_COLLAGE = ["#E9D3DD", "#7A2E4D", "#E07A63"];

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
 * Même composition que l'onglet « Explorer » de l'application mobile.
 */
export function HeroMarketplace({ pros, texte, onRechercher, onAutourDeMoi, localisation, villes }: Props) {
  const [saisie, setSaisie] = useState(texte);
  // La recherche change ailleurs (« Autour de moi » la vide, un raccourci la remplit) : le champ suit.
  const [texteConnu, setTexteConnu] = useState(texte);
  if (texte !== texteConnu) {
    setTexteConnu(texte);
    setSaisie(texte);
  }

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    onRechercher(saisie.trim());
  };
  const nbVilles = new Set(pros.map((p) => p.ville.toLowerCase()).filter(Boolean)).size;
  // Collage : les pros qui ont des photos, les pages les plus fournies d'abord.
  const vitrines = [...pros].filter((p) => p.photos.length > 0).sort((a, b) => b.nbPhotos - a.nbPhotos).slice(0, 3);
  const vedette = vitrines[0] ?? pros[0];

  return (
    <section className="relative isolate overflow-hidden">
      {/* Halos de couleur */}
      <div aria-hidden="true" className="absolute -left-40 -top-40 -z-10 size-[420px] rounded-full bg-prune-soft/70 blur-3xl sm:size-[520px]" />
      <div aria-hidden="true" className="absolute -right-32 top-40 -z-10 size-[320px] rounded-full bg-corail/15 blur-3xl sm:top-24 sm:size-[420px]" />

      <div className="mx-auto grid max-w-[1320px] items-center gap-7 px-5 pb-8 pt-6 sm:px-6 sm:pb-12 sm:pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-16 lg:pt-14">
        <div className="min-w-0">
          {pros.length > 0 && (
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-raised px-3 py-1.5 text-label font-semibold uppercase tracking-[0.12em] text-prune">
              <Goutte className="h-3.5 text-corail" />
              {pluriel(pros.length, "professionnel")}
              {nbVilles > 0 && ` · ${pluriel(nbVilles, "ville")}`}
            </p>
          )}
          <h1 className="mt-4 max-w-[640px] font-display text-[38px] font-semibold leading-[1.08] tracking-[-0.02em] text-ink sm:mt-5 sm:text-[54px] lg:text-[62px]">
            Des ongles qui vous ressemblent, <span className="italic text-prune">près de chez vous</span>
          </h1>
          <p className="mt-3 max-w-[540px] text-body-lg text-ink-muted sm:mt-5">
            Trouvez un prothésiste ongulaire indépendant : ses réalisations, ses tarifs et ses créneaux libres. Vous réservez en ligne, sans créer de compte.
          </p>

          <form role="search" aria-label="Rechercher un professionnel" onSubmit={soumettre} className="mt-6 max-w-[640px] sm:mt-7">
            <div className="flex flex-col gap-2 rounded-[20px] border border-line bg-raised p-2 shadow-[0_12px_32px_rgba(42,26,36,0.18)] transition-colors focus-within:border-prune sm:flex-row sm:items-center">
              <label className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 text-ink-muted">
                <IconeRepere />
                <span className="sr-only">Ville, code postal ou nom du salon</span>
                <input
                  type="search"
                  value={saisie}
                  onChange={(e) => setSaisie(e.target.value)}
                  placeholder="Ville, code postal ou nom du salon"
                  autoComplete="address-level2"
                  enterKeyHint="search"
                  className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={onAutourDeMoi}
                  disabled={localisation === "recherche"}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-md px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-nude disabled:opacity-60"
                >
                  <IconeCible />
                  {localisation === "recherche" ? "Localisation…" : "Autour de moi"}
                </button>
                <button type="submit" className="inline-flex h-12 items-center justify-center rounded-md bg-prune px-6 font-semibold text-on-prune transition-colors hover:bg-prune-hover">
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
            <div className="-mx-5 mt-4 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-1 [&::-webkit-scrollbar]:hidden">
              <span className="flex-none text-small text-ink-muted">Populaires :</span>
              {villes.map((v) => (
                <button
                  key={v.nom}
                  type="button"
                  aria-label={`Rechercher à ${v.nom}`}
                  onClick={() => {
                    setSaisie(v.nom);
                    onRechercher(v.nom);
                  }}
                  className={cx(
                    "h-8 flex-none whitespace-nowrap rounded-full border px-3 text-small font-semibold transition-colors",
                    texte.toLowerCase() === v.nom.toLowerCase() ? "border-prune bg-prune-soft text-prune" : "border-line bg-raised text-ink hover:border-prune hover:text-prune",
                  )}
                >
                  {v.nom}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Collage de réalisations : sous la recherche sur téléphone (comme l'application), à droite sur ordinateur. */}
        {pros.length > 0 && (
          <div aria-hidden="true" className="relative mx-auto h-[210px] w-full max-w-[520px] sm:h-[400px] lg:h-[500px]">
            <Goutte className="absolute -right-2 top-0 hidden h-36 rotate-12 text-corail/25 sm:block" />
            {[0, 1, 2].map((i) => {
              const p = vitrines[i];
              const places = [
                "left-[2%] top-[13%] h-[72%] w-[31%] sm:left-[4%] sm:top-[18%] sm:h-[62%] sm:w-[32%]",
                "left-[34%] top-0 h-[90%] w-[33%] sm:left-[36%] sm:top-[4%] sm:h-[78%] sm:w-[34%]",
                "left-[69%] top-[17%] h-[68%] w-[29%] sm:left-[68%] sm:top-[26%] sm:h-[58%]",
              ];
              return (
                <div
                  key={i}
                  className={cx("absolute overflow-hidden rounded-t-full rounded-b-[24px] border-4 border-raised shadow-[0_12px_32px_rgba(42,26,36,0.22)] sm:rounded-b-[28px]", places[i])}
                  style={{ backgroundColor: p?.teinte ?? TEINTES_COLLAGE[i] }}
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
              <div className="absolute bottom-0 left-0 flex max-w-[80%] items-center gap-2.5 rounded-[20px] border border-line bg-raised py-2 pl-2 pr-3.5 shadow-card sm:bottom-[6%] sm:gap-3 sm:py-2.5 sm:pl-2.5 sm:pr-4">
                <span className="size-9 flex-none overflow-hidden rounded-full sm:size-11" style={{ backgroundColor: vedette.teinte }}>
                  {vedette.photos[0] && <img src={vedette.photos[0]} alt="" className="h-full w-full object-cover" />}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate font-display text-[14px] font-semibold text-ink sm:text-[15px]">{vedette.nomAtelier}</span>
                  <span className="block truncate text-[12px] text-ink-muted">
                    {[vedette.ville, vedette.prixMinCentimes ? `dès ${euros(vedette.prixMinCentimes)}` : ""].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </div>
            )}
            <div className="absolute right-0 top-1 flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white shadow-card sm:top-[8%] sm:gap-2 sm:px-3.5 sm:py-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
              Réservation sans compte
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
