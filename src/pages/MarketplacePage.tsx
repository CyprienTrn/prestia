import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "@/components/espace/EspaceUI";
import { CartePros } from "@/components/marketplace/CartePros";
import { FicheAnnuaire } from "@/components/marketplace/FicheAnnuaire";
import { FiltresAnnuaire } from "@/components/marketplace/FiltresAnnuaire";
import { HeroMarketplace } from "@/components/marketplace/HeroMarketplace";
import { PiedDeSite } from "@/components/marketplace/PiedDeSite";
import { AppelPros, CommentCaMarche } from "@/components/marketplace/SectionsMarketplace";
import { SiteHeader } from "@/components/marketplace/SiteHeader";
import { BadgePromo } from "@/components/promotions/PrixPromo";
import { Icon } from "@/components/ui/Icon";
import { PageLoader } from "@/components/ui/PageLoader";
import { useAnnuaire, useMediaQuery, useRechercheAnnuaire } from "@/hooks/useAnnuaire";
import { siteActuel, useSeo } from "@/hooks/useSeo";
import { specialitesDe, villesPopulaires, type Bornes, type ProAnnuaire } from "@/lib/marketplace";
import { euros, metaAccueil } from "@/lib/seo";

/** Fiches affichées d'un coup, puis « Afficher plus ». */
const PAR_PAGE = 24;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Marketplace : annuaire public des professionnels (même parcours que l'onglet « Explorer » de l'application). */
export function MarketplacePage() {
  useSeo(metaAccueil(siteActuel()));
  const annuaire = useAnnuaire();

  return (
    <>
      <SiteHeader />
      {annuaire.isPending ? (
        <PageLoader variant="marketplace" pleinEcran={false} />
      ) : annuaire.isError ? (
        <main className="mx-auto flex max-w-[560px] flex-col items-center gap-3 px-5 py-20 text-center">
          <h1 className="font-display text-title-2 text-ink">Les professionnels n'ont pas pu s'afficher</h1>
          <p className="text-ink-muted">{annuaire.error.message}</p>
          <button type="button" onClick={() => annuaire.refetch()} className="mt-2 inline-flex h-11 items-center rounded-md bg-prune px-5 font-semibold text-on-prune hover:bg-prune-hover">
            Réessayer
          </button>
        </main>
      ) : (
        <Annuaire pros={annuaire.data} />
      )}
      <PiedDeSite />
    </>
  );
}

function Annuaire({ pros }: { pros: ProAnnuaire[] }) {
  const r = useRechercheAnnuaire(pros);
  // Ordinateur : la carte est toujours à côté de la liste. Téléphone et tablette : bouton Liste / Carte.
  const large = useMediaQuery("(min-width: 1024px)");
  const carteSeule = !large && r.affichage === "carte";
  const [survol, setSurvol] = useState<string | null>(null);
  const [visibles, setVisibles] = useState(PAR_PAGE);
  /** Cadre de la carte après un déplacement : propose « Rechercher dans cette zone ». */
  const [zoneProposee, setZoneProposee] = useState<Bornes | null>(null);
  const resultatsRef = useRef<HTMLElement>(null);

  // Carte plein écran sur téléphone : la page dessous ne défile plus.
  useEffect(() => {
    if (!carteSeule) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, [carteSeule]);

  const versResultats = () =>
    requestAnimationFrame(() => {
      const el = resultatsRef.current;
      if (!el) return;
      const haut = el.getBoundingClientRect().top + window.scrollY - 76;
      if (window.scrollY < haut) window.scrollTo({ top: haut, behavior: "smooth" });
    });

  const nouvelleRecherche = () => {
    setVisibles(PAR_PAGE);
    setZoneProposee(null);
    versResultats();
  };

  const montrer = (slug: string) => {
    r.setSelection(slug);
    if (!large) r.setAffichage("carte");
  };

  const choisi = r.selection ? r.resultats.find((p) => p.slug === r.selection) : undefined;
  const affiches = r.resultats.slice(0, visibles);
  const promos = r.decouverte ? pros.filter((p) => p.promo).slice(0, 10) : [];
  const titre = r.decouverte ? "Nos coups de cœur" : r.titre;
  const sousTitre = r.decouverte
    ? `${pluriel(r.resultats.length, "professionnel")} à découvrir. Indiquez votre ville pour voir qui est près de chez vous.`
    : `${pluriel(r.resultats.length, "professionnel")}${r.bornes ? " dans la zone de la carte" : ""}`;

  return (
    <main>
      <HeroMarketplace
        pros={pros}
        texte={r.criteres.texte}
        localisation={r.localisation}
        villes={villesPopulaires(pros)}
        onRechercher={(texte) => {
          r.rechercherTexte(texte);
          nouvelleRecherche();
        }}
        onAutourDeMoi={async () => {
          await r.autourDeMoi();
          nouvelleRecherche();
        }}
      />

      {/* À partir de deux offres : avec une seule, le bandeau répéterait la première fiche. */}
      {promos.length > 1 && <OffresDuMoment pros={promos} />}

      <section
        id="resultats"
        ref={resultatsRef}
        aria-labelledby="titre-resultats"
        className="mx-auto max-w-[1320px] scroll-mt-20 px-5 pb-14 pt-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(380px,0.8fr)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(420px,0.75fr)]"
      >
        <div className={cx("min-w-0", carteSeule && "hidden")}>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              <h2 id="titre-resultats" className="font-display text-title-1 text-ink">
                {titre}
              </h2>
              <p className="mt-1 text-small text-ink-muted">{sousTitre}</p>
            </div>
            {(r.bornes || r.criteres.texte || r.depuis) && (
              <button
                type="button"
                onClick={() => {
                  r.rechercherTexte("");
                  nouvelleRecherche();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-small font-semibold text-prune hover:underline"
              >
                <Icon name="x" size={16} />
                Effacer la recherche
              </button>
            )}
          </div>

          {pros.length > 0 && (
            <div className="mt-4">
              <FiltresAnnuaire
                criteres={r.criteres}
                specialites={specialitesDe(pros)}
                avecPosition={!!r.centre}
                onChange={(suite) => {
                  r.filtrer(suite);
                  setVisibles(PAR_PAGE);
                }}
              />
            </div>
          )}

          <div className="mt-5">
            {pros.length === 0 ? (
              <Vide titre="Les premiers professionnels arrivent" texte="L'annuaire s'ouvre : revenez bientôt pour trouver un professionnel près de chez vous." />
            ) : r.resultats.length === 0 && r.avantFiltres > 0 ? (
              <Vide titre="Aucun professionnel avec ces filtres" texte="Essayez une autre spécialité ou un autre lieu.">
                <BoutonSecondaire onClick={r.toutRevoir}>Tout revoir</BoutonSecondaire>
              </Vide>
            ) : r.resultats.length === 0 ? (
              <Vide titre="Personne ici pour le moment" texte="Essayez une ville voisine, ou regardez tous les professionnels.">
                <BoutonSecondaire onClick={() => r.rechercherTexte("")}>Voir tous les professionnels</BoutonSecondaire>
              </Vide>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-1 xl:grid-cols-2">
                {affiches.map((p) => (
                  <FicheAnnuaire
                    key={p.slug}
                    pro={p}
                    actif={p.slug === r.selection}
                    distanceKm={r.distances.get(p.slug)}
                    onSurvol={setSurvol}
                    onMontrer={p.position ? montrer : undefined}
                  />
                ))}
              </div>
            )}
            {r.resultats.length > visibles && (
              <div className="mt-6 flex justify-center">
                <BoutonSecondaire onClick={() => setVisibles((n) => n + PAR_PAGE)}>Afficher plus ({r.resultats.length - visibles})</BoutonSecondaire>
              </div>
            )}
          </div>
        </div>

        {/* Carte : à droite et collante sur ordinateur ; plein écran sous l'en-tête sur téléphone. */}
        {pros.length > 0 && (large || carteSeule) && (
          <div
            className={cx(
              "flex flex-col bg-surface",
              carteSeule && "fixed inset-x-0 bottom-0 top-16 z-30",
              large && "sticky top-20 h-[calc(100dvh-6rem)] min-h-[420px] overflow-hidden rounded-[20px] border border-line shadow-card",
            )}
          >
            {carteSeule && (
              <div className="flex-none px-5 pb-3 pt-3">
                <p className="truncate font-display text-title-2 text-ink">{titre}</p>
                <p className="text-small text-ink-muted">{pluriel(r.resultats.length, "professionnel")}</p>
              </div>
            )}
            <div className="relative min-h-0 flex-1">
              <CartePros
                pros={r.resultats}
                selection={r.selection}
                survol={survol}
                onSelection={r.setSelection}
                onBornes={setZoneProposee}
                cadrage={r.cadrage}
                depuis={r.depuis}
                margeBas={carteSeule ? 88 : 12}
                className="h-full w-full"
              />
              {!choisi && (zoneProposee || r.bornes) && (
                <div className={cx("pointer-events-none absolute inset-x-0 z-10 flex justify-center px-3", carteSeule ? "bottom-[88px]" : "bottom-4")}>
                  {zoneProposee ? (
                    <button
                      type="button"
                      onClick={() => {
                        r.chercherDansZone(zoneProposee);
                        setZoneProposee(null);
                        setVisibles(PAR_PAGE);
                      }}
                      className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-small font-semibold text-white shadow-[0_12px_32px_rgba(42,26,36,0.28)] hover:bg-ink/90"
                    >
                      <Icon name="search" size={16} />
                      Rechercher dans cette zone
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        r.oublierZone();
                        setVisibles(PAR_PAGE);
                      }}
                      className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full border border-line bg-raised px-4 text-small font-semibold text-ink shadow-card hover:bg-nude"
                    >
                      <Icon name="x" size={16} />
                      Ne plus suivre la carte
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="flex flex-col gap-10 pb-16 sm:gap-14">
        <CommentCaMarche />
        <AppelPros />
      </div>

      {/* Bascule Liste / Carte, comme dans l'application (téléphone et tablette). */}
      {pros.length > 0 && !large && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div role="group" aria-label="Affichage" className="pointer-events-auto flex rounded-full border border-line bg-raised p-1 shadow-[0_12px_32px_rgba(42,26,36,0.18)]">
            {(
              [
                ["liste", "Liste", <Icon key="l" name="list" size={18} />],
                ["carte", "Carte", <Icon key="c" name="mapPin" size={18} />],
              ] as const
            ).map(([valeur, libelle, icone]) => (
              <button
                key={valeur}
                type="button"
                aria-pressed={r.affichage === valeur}
                onClick={() => {
                  r.setAffichage(valeur);
                  if (valeur === "liste") requestAnimationFrame(versResultats);
                }}
                className={cx(
                  "inline-flex h-10 w-[104px] items-center justify-center gap-1.5 rounded-full text-small font-semibold transition-colors",
                  r.affichage === valeur ? "bg-ink text-white" : "text-ink hover:bg-nude",
                )}
              >
                {icone}
                {libelle}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

/** « En ce moment » : les pros qui ont une offre en cours, en bandeau défilant (accueil sans recherche). */
function OffresDuMoment({ pros }: { pros: ProAnnuaire[] }) {
  return (
    <section aria-labelledby="titre-offres" className="mx-auto max-w-[1320px] px-5 pb-8 sm:px-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="titre-offres" className="font-display text-title-2 text-ink">
          Offres du moment
        </h2>
        <span className="text-small text-ink-muted">{pluriel(pros.length, "offre")}</span>
      </div>
      <ul className="-mx-5 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-6 sm:gap-4 sm:px-6 [&::-webkit-scrollbar]:hidden">
        {pros.map((p) => (
          <li key={p.slug} className="w-[220px] flex-none snap-start sm:w-[250px]">
            <Link to={`/pros/${p.slug}`} className="group block text-ink no-underline">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[20px] shadow-card" style={{ backgroundColor: p.teinte }}>
                {p.photos[0] && (
                  <img src={p.photos[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                )}
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-ink/70 to-transparent" />
                {p.promo && <BadgePromo promo={p.promo} className="absolute left-3 top-3 shadow-card" />}
                <span className="absolute inset-x-3 bottom-3 text-white">
                  <span className="block truncate font-display text-[18px] font-semibold leading-tight">{p.nomAtelier}</span>
                  <span className="block truncate text-small text-white/85">
                    {[p.ville, p.promo?.prixCentimes ? `dès ${euros(p.promo.prixCentimes)}` : p.prixMinCentimes ? `dès ${euros(p.prixMinCentimes)}` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BoutonSecondaire({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-raised px-5 font-semibold text-ink transition-colors hover:bg-nude">
      {children}
    </button>
  );
}

function Vide({ titre, texte, children }: { titre: string; texte: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[20px] border border-dashed border-line px-5 py-10 text-center">
      <span aria-hidden="true" className="flex size-[52px] items-center justify-center rounded-full bg-prune-soft text-prune">
        <Icon name="search" size={22} />
      </span>
      <h3 className="mt-1 font-display text-title-2 text-ink">{titre}</h3>
      <p className="max-w-[420px] text-ink-muted">{texte}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}
