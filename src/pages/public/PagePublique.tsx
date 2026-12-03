import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { AccountMenu } from "@/components/AccountMenu";
import { BoutonEcrire } from "@/components/messagerie/BoutonEcrire";
import { EncartFidelite } from "@/components/fidelite/EncartFidelite";
import { Button } from "@/components/ui/Button";
import { EtatCarte, IconeChevronGauche, IconeCroix, IconeTelephone, cx } from "@/components/espace/EspaceUI";
import { PastilleType } from "@/components/espace/ExceptionPanneau";
import { formatDuree, formatPrix } from "@/lib/affichage";
import { BadgePromo, PrixPromo } from "@/components/promotions/PrixPromo";
import { promotionsPubliques } from "@/lib/promotionsService";
import { aujourdhuiIso, dateDepuisIso, decalerJour, plagesHabituelles, versHeure } from "@/lib/exceptionsPlanningService";
import {
  getPagePublique,
  type PagePublique as Page,
  type PrestationPublique,
  type RealisationPublique,
} from "@/lib/pagePubliqueService";
import { PageLoader } from "@/components/ui/PageLoader";
import { siteActuel, useSeo } from "@/hooks/useSeo";
import { metaPagePro, titreAvecSite } from "@/lib/seo";
import { useAuth } from "@/hooks/useAuth";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { PageSignature } from "@/components/signature/PageSignature";
import { useTitrePersonnalise } from "@/components/signature/contexte";
import { pageSignaturePublique } from "@/lib/pageSignatureService";
import { accentDe, type ConfigSignature } from "@/lib/pageSignature";
import { CadreGrille, GrilleCreneaux, type JourCreneaux } from "@/components/reservation/GrilleCreneaux";
import { ApparenceGrilleContexte, useApparenceGrille, type ApparenceGrille } from "@/components/reservation/contexteGrille";
import { boutonGrille, couleurGrille, titreGrille } from "@/lib/grilleReservation";
import { joursPour, lienReservation, libelleJourProche } from "@/lib/reservation";

import { LogoPrestia } from "@/components/marque/LogoPrestia";
/* ================================================================== */
/* Constantes et libellés                                              */
/* ================================================================== */

/** Lien vers le parcours de réservation (déplacé dans src/lib/reservation.ts, gardé ici pour les imports existants). */
export { lienReservation };

const JOURS = [
  { index: 1, court: "lun.", long: "Lundi" },
  { index: 2, court: "mar.", long: "Mardi" },
  { index: 3, court: "mer.", long: "Mercredi" },
  { index: 4, court: "jeu.", long: "Jeudi" },
  { index: 5, court: "ven.", long: "Vendredi" },
  { index: 6, court: "sam.", long: "Samedi" },
  { index: 0, court: "dim.", long: "Dimanche" },
];

const jourMois = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });

const LIEUX = { salon: "Au salon", domicile: "À domicile", deplacement: "Se déplace" } as const;

/** Vrai quand le pro connecté consulte sa propre page publique. */
const MaPage = createContext(false);

/** « Écrire » n'a pas de sens sur sa propre page : le bouton disparaît. */
function Ecrire(props: ComponentProps<typeof BoutonEcrire>) {
  return useContext(MaPage) ? null : <BoutonEcrire {...props} />;
}

function lieuPublic(page: Page) {
  if (page.typeLieu === "deplacement") return `Se déplace autour de ${page.ville || "sa ville"}${page.rayonKm ? ` · ${page.rayonKm} km` : ""}`;
  return [page.quartier, page.ville].filter(Boolean).join(", ");
}

function phraseAnnulation(page: Page) {
  if (page.annulationDelaiHeures === 0) return "Annulation gratuite jusqu'à l'heure du rendez-vous.";
  const delai =
    page.annulationDelaiHeures % 24 === 0 && page.annulationDelaiHeures > 24
      ? `${page.annulationDelaiHeures / 24} jours`
      : `${page.annulationDelaiHeures} h`;
  return `Annulation gratuite jusqu'à ${delai} avant le rendez-vous.`;
}

function libelleAcompte(prestation: PrestationPublique) {
  if (prestation.acompteType === "fixe") return `Acompte de ${formatPrix(prestation.acompteValeur)} à la réservation`;
  if (prestation.acompteType === "pourcentage")
    return `Acompte de ${formatPrix(Math.round((prestation.prixCentimes * prestation.acompteValeur) / 100))} à la réservation`;
  return null;
}

const libelleOption = (prix: number, unite: "forfait" | "ongle") => `+ ${formatPrix(prix)}${unite === "ongle" ? " / ongle" : ""}`;

/** Fond très léger dans la teinte de la pro (hex + alpha). */
const voile = (teinte: string, alpha = "1A") => `${teinte}${alpha}`;

/* ================================================================== */
/* Page                                                                */
/* ================================================================== */

export function PagePublique() {
  const { slug = "" } = useParams();
  const { data: page, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["page-publique", slug.toLowerCase()],
    queryFn: () => getPagePublique(slug),
    staleTime: 60_000,
  });

  // Formule Signature : version personnalisée publiée (null : page simple, comme avant).
  const signature = useQuery({
    queryKey: ["page-signature", page?.proId],
    queryFn: () => pageSignaturePublique(page!.proId, page!),
    enabled: !!page,
    staleTime: 60_000,
  });

  // Promotions en cours : prix réduits (calculés par la base, comme à la réservation).
  const promotions = useQuery({
    queryKey: ["promotions-publiques", page?.proId],
    queryFn: () => promotionsPubliques([page!.proId]),
    enabled: !!page,
    staleTime: 60_000,
  });
  const pageAvecPromos = useMemo(() => {
    if (!page || !promotions.data || promotions.data.size === 0) return page;
    return {
      ...page,
      prestations: page.prestations.map((p) => {
        const promo = promotions.data.get(p.id);
        return promo ? { ...p, prixCentimes: promo.prixCentimes, promo } : p;
      }),
    };
  }, [page, promotions.data]);

  useMetaPage(page ?? null, !isLoading && !error && !page);

  if (isLoading || (page && (signature.isLoading || promotions.isLoading))) return <PageLoader variant="public" />;

  if (error) {
    return (
      <main className="min-h-dvh bg-surface px-4 py-16">
        <EtatCarte
          ton="alerte"
          titre="Cette page n'a pas pu être chargée"
          action={
            <Button type="button" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? "Nouvelle tentative…" : "Réessayer"}
            </Button>
          }
        >
          Vérifiez votre connexion puis réessayez.
        </EtatCarte>
      </main>
    );
  }

  if (!pageAvecPromos) return <Introuvable />;

  return <Contenu page={pageAvecPromos} signature={signature.data ?? null} />;
}

/**
 * Contenu de la page publique pour l'aperçu de l'éditeur Signature (dans un cadre) :
 * même rendu que pour les visiteurs, sans le bandeau du propriétaire.
 */
export function ContenuPagePublique({ page, signature }: { page: Page; signature: ConfigSignature | null }) {
  return <Contenu page={page} signature={signature} apercu />;
}

/**
 * Référencement : titre, description, adresse canonique, Open Graph et fiche schema.org (NailSalon).
 * Une adresse inconnue est marquée « noindex », pour que Google ne la garde pas.
 */
function useMetaPage(page: Page | null, introuvable: boolean) {
  const { pathname } = useLocation();
  useSeo(
    page
      ? metaPagePro(page, siteActuel())
      : introuvable
        ? { titre: titreAvecSite("Page introuvable"), description: "Cette page n'existe pas ou n'est plus en ligne.", chemin: pathname, indexable: false }
        : null,
  );
}

function Contenu({ page: pageBrute, signature = null, apercu = false }: { page: Page; signature?: ConfigSignature | null; apercu?: boolean }) {
  // Formule Signature : la couleur de l'ambiance remplace celle de l'atelier partout (boutons, sélection, créneaux).
  const signatureTeinte = signature?.style.teinte;
  const page = useMemo(() => (signatureTeinte ? { ...pageBrute, teinte: signatureTeinte } : pageBrute), [pageBrute, signatureTeinte]);
  const [maintenant] = useState(() => new Date());
  const [choisieId, setChoisieId] = useState<string | null>(page.prestations[0]?.id ?? null);
  const choisie = page.prestations.find((p) => p.id === choisieId) ?? page.prestations[0] ?? null;
  const style = { "--teinte": page.teinte, "--voile": voile(page.teinte) } as CSSProperties;

  // Le pro connecté regarde-t-il sa propre page ? (Requête jamais lancée pour un client.)
  const { user, profile } = useAuth();
  const { data: monPro } = useQuery({
    queryKey: ["my-pro", user?.id],
    queryFn: getOrCreateMyPro,
    enabled: !!user && profile?.role === "pro",
  });
  const estMaPage = !!monPro && (monPro.id === page.proId || monPro.slug === page.slug);

  // Disponibilités : seulement si les horaires et les créneaux pris sont lisibles.
  const jours = useMemo(() => {
    if (!choisie) return null;
    // Toute l'équipe réunie : un créneau est libre si au moins une personne peut le prendre.
    return joursPour(page, choisie, choisie.dureeMinutes, null, Math.min(14, page.horizonJours + 1), maintenant);
  }, [choisie, page, maintenant]);

  // Jour choisi partagé par la section mobile et le panneau de réservation (ordinateur).
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const iso = jours ? jourEffectif(jours, jourChoisi) : null;

  const premierLibre = jours?.find((j) => j.creneaux.length > 0);
  const prochaineDispo = premierLibre ? `${libelleJour(premierLibre.iso)} à ${versHeure(premierLibre.creneaux[0])}` : null;
  const dispoCetteSemaine = !!jours?.slice(0, 7).some((j) => j.creneaux.length > 0);
  const avecRealisations = page.realisations.length > 0;
  const [photoOuverte, setPhotoOuverte] = useState<number | null>(null);

  const pied = (
    <footer className="mt-16 border-t border-line px-4 pt-6 text-center text-small text-ink-muted lg:mt-28 lg:flex lg:items-center lg:justify-between lg:px-0 lg:py-10 lg:text-left">
      <p className="inline-flex items-center gap-2">
        Réservation en ligne avec
        <a href="/" className="inline-flex text-ink" aria-label="Prestia">
          <LogoPrestia className="h-[1.15rem] translate-y-[-1px]" titre={null} />
        </a>
      </p>
      <Link to="/" className="font-semibold text-ink underline-offset-2 hover:underline">
        Trouver un autre professionnel
      </Link>
    </footer>
  );
  const visionneuse =
    photoOuverte !== null ? (
      <Visionneuse page={page} index={photoOuverte} onIndex={setPhotoOuverte} onFermer={() => setPhotoOuverte(null)} />
    ) : null;

  // Formule Signature : mêmes sections et même réservation, dans l'ordre et l'ambiance choisis par le pro.
  if (signature) {
    const apparence: ApparenceGrille = {
      grille: signature.grille,
      couleur: couleurGrille(signature.grille, { principale: signature.style.teinte, accent: accentDe(signature.style) }),
    };
    return (
      <ApparenceGrilleContexte.Provider value={apparence}>
      <MaPage.Provider value={estMaPage && !apercu}>
        <PageSignature
          page={page}
          config={signature}
          prochaineDispo={prochaineDispo}
          onOuvrirPhoto={setPhotoOuverte}
          avant={estMaPage && !apercu ? <BandeauProprietaire /> : null}
          barre={(sections, fond) => (
            <BarreDesktop page={page} prestation={choisie} avecRealisations={avecRealisations} sections={sections} fond={fond} />
          )}
          natives={{
            prestations: <SectionPrestations page={page} choisie={choisie} onChoisir={setChoisieId} />,
            disponibilites:
              jours && choisie ? <SectionDisponibilites page={page} prestation={choisie} jours={jours} iso={iso} onJour={setJourChoisi} /> : null,
            fidelite: <EncartFidelite proId={page.proId} atelier={page.nomAtelier} />,
            realisations: avecRealisations ? <SectionRealisations page={page} onOuvrir={setPhotoOuverte} /> : null,
            infos: <SectionInfos page={page} />,
          }}
          reservation={<PanneauReservation page={page} prestation={choisie} jours={jours} iso={iso} onJour={setJourChoisi} />}
          pied={pied}
          apres={
            <>
              <BarreMobile page={page} prestation={choisie} />
              {visionneuse}
            </>
          }
        />
      </MaPage.Provider>
      </ApparenceGrilleContexte.Provider>
    );
  }

  return (
    <MaPage.Provider value={estMaPage}>
    <div className="min-h-dvh bg-surface font-sans text-body text-ink" style={style}>
      {estMaPage && <BandeauProprietaire />}
      <BarreDesktop page={page} prestation={choisie} avecRealisations={avecRealisations} />

      <main className="mx-auto max-w-[1180px] pb-36 lg:px-8 lg:pb-0">
        {/* Téléphone : en-tête et pastilles de navigation inchangés */}
        <div className="lg:hidden">
          <EnTete page={page} dispoCetteSemaine={dispoCetteSemaine} />
        </div>
        <NavigationSections avecDisponibilites={!!jours} avecRealisations={avecRealisations} />

        {/* Ordinateur : vitrine */}
        <HeroDesktop
          page={page}
          prochaineDispo={prochaineDispo}
          dispoCetteSemaine={dispoCetteSemaine}
          onOuvrirPhoto={setPhotoOuverte}
        />

        <div className="px-4 lg:mt-24 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14 lg:px-0">
          <div className="min-w-0 space-y-10">
            <SectionPrestations page={page} choisie={choisie} onChoisir={setChoisieId} />
            {jours && choisie && (
              <div className="lg:hidden">
                <SectionDisponibilites page={page} prestation={choisie} jours={jours} iso={iso} onJour={setJourChoisi} />
              </div>
            )}
            <EncartFidelite proId={page.proId} atelier={page.nomAtelier} />
          </div>

          <aside className="hidden lg:block" aria-label="Votre réservation">
            <div className="sticky top-24">
              <PanneauReservation page={page} prestation={choisie} jours={jours} iso={iso} onJour={setJourChoisi} />
            </div>
          </aside>
        </div>

        <div className="mt-10 space-y-10 px-4 lg:mt-28 lg:space-y-28 lg:px-0">
          {avecRealisations && <SectionRealisations page={page} onOuvrir={setPhotoOuverte} />}
          <SectionInfos page={page} />
        </div>

        {pied}
      </main>

      <BarreMobile page={page} prestation={choisie} />

      {visionneuse}
    </div>
    </MaPage.Provider>
  );
}

/* ================================================================== */
/* Outils partagés                                                     */
/* ================================================================== */

const libelleJour = libelleJourProche;

/** Le jour choisi n'est conservé que s'il a encore des créneaux pour la prestation sélectionnée. */
function jourEffectif(jours: JourCreneaux[], choisi: string | null) {
  if (choisi && jours.some((j) => j.iso === choisi && j.creneaux.length > 0)) return choisi;
  return jours.find((j) => j.creneaux.length > 0)?.iso ?? null;
}

/** Section visible à l'écran, pour surligner la navigation. */
function useSectionActive(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  const cle = ids.join("|");
  useEffect(() => {
    const observateur = new IntersectionObserver(
      (entrees) => {
        const visible = entrees.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-25% 0px -60% 0px" },
    );
    cle.split("|").forEach((id) => {
      const element = document.getElementById(id);
      if (element) observateur.observe(element);
    });
    return () => observateur.disconnect();
  }, [cle]);
  return active;
}

function usePartager(titre: string) {
  const [message, setMessage] = useState<string | null>(null);
  async function partager() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: titre, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Lien copié");
        window.setTimeout(() => setMessage(null), 2000);
      }
    } catch {
      /* partage annulé */
    }
  }
  return { partager, message };
}

function IconePartager() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
      <path d="M16 6l-4-4-4 4" />
      <path d="M12 2v13" />
    </svg>
  );
}

/* ================================================================== */
/* Retour à la marketplace                                             */
/* ================================================================== */

/**
 * Retour vers la liste des professionnels.
 * Si le client arrive de la marketplace (state { depuis: "marketplace" } sur le lien de la carte),
 * on revient en arrière : elle retrouve sa recherche, ses filtres et sa position dans la liste.
 * Sinon (lien partagé, moteur de recherche), on ouvre la marketplace.
 */
/**
 * Bouton retour de la page publique.
 * - Arrivé depuis l'application (liste, espace pro, messages…) : revient à la page précédente.
 * - Arrivé directement (lien partagé, nouvel onglet) : mène à la liste des professionnels,
 *   ou à l'espace pro quand c'est sa propre page.
 */
function RetourMarketplace({ variante }: { variante: "banniere" | "barre" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const estMaPage = useContext(MaPage);
  const depuis = (location.state as { depuis?: string } | null)?.depuis;
  // React Router donne la clé « default » à la toute première page ouverte : pas d'historique interne.
  const avecHistorique = location.key !== "default";

  let court: string;
  let libelle: string;
  if (depuis === "marketplace") {
    court = "Professionnels";
    libelle = "Retour à la liste des professionnels";
  } else if (depuis === "espace" || (estMaPage && !avecHistorique)) {
    court = "Mon espace";
    libelle = "Retour à mon espace";
  } else if (avecHistorique) {
    court = "Retour";
    libelle = "Revenir à la page précédente";
  } else {
    court = "Professionnels";
    libelle = "Voir tous les professionnels";
  }
  const destination = estMaPage ? "/espace/agenda" : "/";

  const contenu =
    variante === "banniere" ? (
      <>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-raised transition-transform duration-200 group-hover:-translate-x-0.5"
          style={{ backgroundColor: "var(--teinte)" }}
        >
          <IconeChevronGauche taille={18} />
        </span>
        <span className="pr-1">{court}</span>
      </>
    ) : (
      <>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-line bg-raised text-ink transition-all duration-200 group-hover:-translate-x-0.5 group-hover:border-[color:var(--teinte)] group-hover:text-[color:var(--teinte)]"
        >
          <IconeChevronGauche taille={16} />
        </span>
        <span className="whitespace-nowrap">{court}</span>
      </>
    );

  const classes =
    variante === "banniere"
      ? "group inline-flex h-11 items-center gap-2 rounded-full bg-[rgba(255,255,255,0.92)] py-1.5 pl-1.5 pr-3 text-small font-semibold text-ink shadow-card backdrop-blur no-underline transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2"
      : "group -ml-1.5 inline-flex h-10 items-center gap-2 rounded-full py-1 pl-1 pr-2 text-small text-ink-muted no-underline transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)]";

  return avecHistorique ? (
    <button type="button" onClick={() => navigate(-1)} aria-label={libelle} title={libelle} className={classes}>
      {contenu}
    </button>
  ) : (
    <Link to={destination} aria-label={libelle} title={libelle} className={classes}>
      {contenu}
    </Link>
  );
}

/** Bandeau réservé au pro qui consulte sa propre page. */
function BandeauProprietaire() {
  return (
    <div className="bg-ink text-raised">
      <div className="mx-auto flex max-w-[1180px] items-center gap-4 px-4 py-2.5 lg:px-8">
        <p className="flex min-w-0 flex-1 items-center gap-2.5 text-small">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="flex-none opacity-80">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span className="min-w-0">
            <strong className="whitespace-nowrap font-semibold">Votre page publique</strong>
            <span className="hidden opacity-75 sm:inline"> · telle que la voient vos clients</span>
          </span>
        </p>
        <div className="flex flex-none gap-2">
          <Link
            to="/espace/reglages"
            className="inline-flex h-9 items-center rounded-full border border-white/25 px-3.5 text-small font-semibold text-raised no-underline transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="sm:hidden">Modifier</span>
            <span className="hidden sm:inline">Modifier ma page</span>
          </Link>
          <Link
            to="/espace/agenda"
            className="hidden h-9 items-center rounded-full bg-raised px-3.5 text-small font-semibold text-ink no-underline transition-colors hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:inline-flex"
          >
            Mon espace
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Ordinateur : barre de navigation fixe                               */
/* ================================================================== */

function BarreDesktop({
  page,
  prestation,
  avecRealisations,
  sections: sectionsSignature,
  fond,
}: {
  page: Page;
  prestation: PrestationPublique | null;
  avecRealisations: boolean;
  /** Formule Signature : sections affichées, dans l'ordre et avec les titres choisis. */
  sections?: Array<{ id: string; libelle: string }>;
  fond?: string;
}) {
  const { user } = useAuth();
  const sections = sectionsSignature ?? [
    { id: "prestations", libelle: "Prestations" },
    ...(avecRealisations ? [{ id: "realisations", libelle: "Réalisations" }] : []),
    { id: "infos", libelle: "Infos pratiques" },
  ];
  const active = useSectionActive(sections.map((s) => s.id));
  const { partager, message } = usePartager(page.nomAtelier);

  return (
    <header
      className="sticky top-0 z-30 hidden border-b border-line bg-[rgba(251,247,244,0.92)] backdrop-blur lg:block"
      style={fond ? { backgroundColor: fond } : undefined}
    >
      <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-10 px-8">
        <div className="flex flex-none items-center gap-3">
          <RetourMarketplace variante="barre" />
          <span aria-hidden="true" className="h-6 w-px flex-none bg-line" />
          <a
            href="#"
            className="max-w-[260px] truncate font-display text-title-2 text-ink"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            {page.nomAtelier}
          </a>
        </div>
        <nav aria-label="Sections de la page" className="min-w-0">
          <ul className="flex items-center gap-7 overflow-hidden">
            {sections.map(({ id, libelle }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={active === id ? "true" : undefined}
                  className={cx(
                    "relative inline-flex h-16 items-center whitespace-nowrap text-small transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)]",
                    active === id ? "font-semibold text-ink" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {libelle}
                  {active === id && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[color:var(--teinte)]" />}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              aria-label="Partager la page"
              onClick={partager}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-raised text-ink transition-colors hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)]"
            >
              <IconePartager />
            </button>
            {message && (
              <span role="status" className="absolute right-0 top-12 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-small text-raised">
                {message}
              </span>
            )}
          </div>
          <Ecrire proId={page.proId} nom={page.nomAtelier} variante="barre" />
          {prestation && (
            <Link
              to={lienReservation(page.slug, prestation.id)}
              className="inline-flex h-10 items-center rounded-md px-4 text-small font-semibold text-on-prune transition-opacity hover:opacity-90"
              style={{ backgroundColor: page.teinte }}
            >
              Réserver
            </Link>
          )}
          {user && <AccountMenu raccourciEspace={false} />}
        </div>
      </div>
    </header>
  );
}

/* ================================================================== */
/* Ordinateur : vitrine d'ouverture                                    */
/* ================================================================== */

function HeroDesktop({
  page,
  prochaineDispo,
  dispoCetteSemaine,
  onOuvrirPhoto,
}: {
  page: Page;
  prochaineDispo: string | null;
  dispoCetteSemaine: boolean;
  onOuvrirPhoto: (index: number) => void;
}) {
  const annulation =
    page.annulationDelaiHeures === 0 ? "Gratuite jusqu'au rendez-vous" : `Gratuite jusqu'à ${page.annulationDelaiHeures} h avant`;
  const lieu = lieuPublic(page);
  const realisationPresentation = page.realisations.find((photo) => photo.aLaUne) ?? page.realisations[0];
  const photoPresentation = page.photoProfilUrl || realisationPresentation?.url;

  return (
    <section
      aria-labelledby="titre-atelier"
      className={photoPresentation ? "hidden lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:items-center lg:gap-16 lg:pt-14" : "hidden lg:block lg:pt-14"}
    >
      <div className="min-w-0">
        <p className="text-small font-semibold" style={{ color: page.teinte }}>
          Prothésiste ongulaire{lieu && ` · ${lieu}`}
        </p>
        <h1 id="titre-atelier" className="mt-3 font-display text-[60px] font-semibold leading-[64px] tracking-[-0.02em] text-ink">
          {page.nomAtelier}
        </h1>
        {page.description && <p className="mt-5 max-w-[54ch] text-body-lg text-ink">{page.description}</p>}
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="En bref">
          <Pastille>{LIEUX[page.typeLieu]}</Pastille>
          {page.specialites.slice(0, 5).map((s) => (
            <Pastille key={s}>{s}</Pastille>
          ))}
          {dispoCetteSemaine && (
            <Pastille>
              <span className="inline-flex items-center gap-1.5 text-sauge">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sauge" />
                Disponible cette semaine
              </span>
            </Pastille>
          )}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="#prestations"
            className="inline-flex h-12 items-center rounded-md px-6 font-semibold text-on-prune transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2"
            style={{ backgroundColor: page.teinte }}
          >
            Prendre rendez-vous
          </a>
          {page.realisations.length > 0 && (
            <a
              href="#realisations"
              className="inline-flex h-12 items-center rounded-md border border-line bg-raised px-6 font-medium text-ink transition-colors hover:bg-nude"
            >
              Voir les réalisations
            </a>
          )}
        </div>
        <dl className="mt-12 grid grid-cols-3 gap-6 border-t border-line pt-6">
          <div>
            <dt className="text-label text-ink-muted">Prochaine disponibilité</dt>
            <dd className={cx("mt-1 font-semibold tabular-nums", prochaineDispo ? "text-sauge" : "text-ink")}>
              {prochaineDispo ?? "Voir l'agenda"}
            </dd>
          </div>
          <div>
            <dt className="text-label text-ink-muted">Annulation</dt>
            <dd className="mt-1 font-semibold text-ink">{annulation}</dd>
          </div>
          <div>
            <dt className="text-label text-ink-muted">Réservation</dt>
            <dd className="mt-1 font-semibold text-ink">En ligne, sans compte</dd>
          </div>
        </dl>
      </div>

      {photoPresentation && (
        <PhotoPresentation
          page={page}
          imageUrl={photoPresentation}
          label={page.photoProfilUrl ? `Photo de ${page.nomAtelier}` : texteAlt(page, realisationPresentation)}
          onOuvrir={page.photoProfilUrl || !realisationPresentation ? undefined : () => onOuvrirPhoto(page.realisations.indexOf(realisationPresentation))}
        />
      )}
    </section>
  );
}

function PhotoPresentation({
  page,
  imageUrl,
  label,
  onOuvrir,
}: {
  page: Page;
  imageUrl: string;
  label: string;
  onOuvrir?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOuvrir}
      disabled={!onOuvrir}
      aria-label={onOuvrir ? `Agrandir : ${label}` : label}
      className="group relative mt-8 block aspect-[4/3] w-full overflow-hidden rounded-xl bg-nude shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2 lg:mt-0"
    >
      <img src={imageUrl} alt={label} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/75 to-transparent" aria-hidden="true" />
      <span className="absolute inset-x-5 bottom-4 text-left font-semibold text-raised">
        {page.photoProfilUrl ? `L'univers de ${page.nomAtelier}` : label}
      </span>
    </button>
  );
}

/* ================================================================== */
/* Ordinateur : panneau de réservation fixe                            */
/* ================================================================== */

function PanneauReservation({
  page,
  prestation,
  jours,
  iso,
  onJour,
}: {
  page: Page;
  prestation: PrestationPublique | null;
  jours: JourCreneaux[] | null;
  iso: string | null;
  onJour: (iso: string) => void;
}) {
  const { grille } = useApparenceGrille();
  if (!prestation) return null;
  const acompte = libelleAcompte(prestation);
  return (
    <CadreGrille couleurAtelier={page.teinte} variante="panneau" className="overflow-hidden rounded-lg border border-line bg-raised shadow-card">
      {grille.recap && (
        <div className="p-6">
          <p className="text-label text-ink-muted">Votre réservation</p>
          <div className="mt-3 flex items-start gap-3">
            <span aria-hidden="true" className="h-14 w-11 flex-none rounded-b-[12px] rounded-t-[22px]" style={{ backgroundColor: voile(page.teinte, "26") }} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{prestation.nom}</p>
              <p className="text-small text-ink-muted tabular-nums">{formatDuree(prestation.dureeMinutes)}</p>
              {prestation.promo && <BadgePromo className="mt-1.5" promo={prestation.promo} />}
            </div>
            <PrixPromo prixCentimes={prestation.prixCentimes} promo={prestation.promo} />
          </div>
          {acompte && <p className="mt-3 text-small text-ink-muted">{acompte}</p>}
          {prestation.options.length > 0 && (
            <p className="mt-2 text-small text-ink-muted">
              Options au choix à l'étape suivante : {prestation.options.map((o) => o.nom.toLowerCase()).join(", ")}.
            </p>
          )}
        </div>
      )}

      {jours && (
        <div className={cx("p-6", grille.recap && "border-t border-line")}>
          <p className="text-label text-ink-muted">{titreGrille(grille)}</p>
          {!grille.recap && (
            <p className="mt-1 text-small text-ink-muted">
              {prestation.nom} · {formatDuree(prestation.dureeMinutes)}
            </p>
          )}
          <div className="mt-3">
            <ChoixCreneau page={page} prestation={prestation} jours={jours} iso={iso} onJour={onJour} variante="panneau" />
          </div>
        </div>
      )}

      <div className={cx("p-6", (grille.recap || jours) && "border-t border-line")}>
        <BoutonReserver page={page} prestation={prestation} pleineLargeur />
        {grille.ecrire && <Ecrire proId={page.proId} nom={page.nomAtelier} variante="lien" className="mt-2" />}
        {grille.annulation && <p className="mt-2 text-small text-ink-muted">{phraseAnnulation(page)}</p>}
      </div>
    </CadreGrille>
  );
}

/* ================================================================== */
/* En-tête                                                             */
/* ================================================================== */

function EnTete({ page, dispoCetteSemaine }: { page: Page; dispoCetteSemaine: boolean }) {
  const { partager, message } = usePartager(page.nomAtelier);

  const boutonRond =
    "flex h-11 w-11 items-center justify-center rounded-full bg-raised text-ink shadow-card transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)]";

  return (
    <header>
      {/* Bandeau : capsules signature dans la teinte de la pro */}
      <div className="relative h-40 overflow-hidden bg-nude sm:h-48 lg:rounded-lg">
        <div aria-hidden="true" className="absolute bottom-0 right-6 flex items-end gap-2.5 sm:right-10 sm:gap-3">
          {[84, 112, 100, 72].map((hauteur, i) => (
            <span
              key={i}
              className="w-[26px] rounded-t-full sm:w-[32px]"
              style={{
                height: hauteur,
                backgroundColor: i === 1 ? "#E07A63" : i === 3 ? voile(page.teinte, "33") : page.teinte,
              }}
            />
          ))}
        </div>
        <div className="absolute inset-x-4 top-4 flex justify-between">
          <RetourMarketplace variante="banniere" />
          <div className="relative flex gap-2">
            <Ecrire proId={page.proId} nom={page.nomAtelier} variante="rond" />
            <button type="button" aria-label="Partager la page" className={boutonRond} onClick={partager}>
              <IconePartager />
            </button>
            {message && (
              <span role="status" className="absolute right-0 top-12 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-small text-raised">
                {message}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="relative px-4 lg:px-0">
        <div
          aria-hidden="true"
          className="-mt-10 flex h-20 w-20 items-center justify-center rounded-full border-4 border-surface font-display text-[28px] font-semibold lg:ml-6"
          style={{ backgroundColor: "#FFFFFF", color: page.teinte }}
        >
          <span className="flex h-full w-full items-center justify-center rounded-full" style={{ backgroundColor: voile(page.teinte) }}>
            {page.nomAtelier.charAt(0).toUpperCase()}
          </span>
        </div>
        <div className="lg:px-6">
          <h1 className="mt-3 font-display text-title-1 text-ink sm:text-display">{page.nomAtelier}</h1>
          <p className="mt-1 text-ink-muted">
            Prothésiste ongulaire{lieuPublic(page) && ` · ${lieuPublic(page)}`}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="En bref">
            <Pastille>{LIEUX[page.typeLieu]}</Pastille>
            {page.specialites.slice(0, 4).map((s) => (
              <Pastille key={s}>{s}</Pastille>
            ))}
            {dispoCetteSemaine && (
              <Pastille>
                <span className="inline-flex items-center gap-1.5 text-sauge">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sauge" />
                  Disponible cette semaine
                </span>
              </Pastille>
            )}
          </ul>
          {page.description && <p className="mt-4 max-w-prose text-ink">{page.description}</p>}
        </div>
      </div>
    </header>
  );
}

function Pastille({ children }: { children: ReactNode }) {
  return (
    <li className="rounded-full border border-line bg-raised px-2.5 py-1.5 text-label text-ink">{children}</li>
  );
}

/* ================================================================== */
/* Navigation entre sections                                           */
/* ================================================================== */

function NavigationSections({ avecDisponibilites, avecRealisations }: { avecDisponibilites: boolean; avecRealisations: boolean }) {
  const sections = [
    { id: "prestations", libelle: "Prestations" },
    ...(avecDisponibilites ? [{ id: "disponibilites", libelle: "Disponibilités" }] : []),
    ...(avecRealisations ? [{ id: "realisations", libelle: "Réalisations" }] : []),
    { id: "infos", libelle: "Infos pratiques" },
  ];
  const active = useSectionActive(sections.map((s) => s.id));

  return (
    <nav aria-label="Sections de la page" className="sticky top-0 z-20 mt-6 border-b border-line bg-surface px-4 py-2 lg:hidden">
      <ul className="flex gap-2 overflow-x-auto">
        {sections.map(({ id, libelle }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={active === id ? "true" : undefined}
              className={cx(
                "inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-small transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)]",
                active === id ? "bg-ink font-semibold text-raised" : "border border-line bg-raised text-ink hover:bg-nude",
              )}
            >
              {libelle}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function TitreSection({ id, children, sousTitre }: { id: string; children: ReactNode; sousTitre?: ReactNode }) {
  // Formule Signature : titre et sous-titre choisis par le pro, sinon ceux d'origine.
  const perso = useTitrePersonnalise(id);
  const texteSousTitre = perso?.sousTitre ?? sousTitre;
  return (
    // sig-titre-bloc / sig-titre : suivent le style de titres choisi en formule Signature (sans effet sinon).
    <div className="sig-titre-bloc mb-4 lg:mb-6">
      <h2 id={`titre-${id}`} className="sig-titre font-display text-title-2 text-ink lg:text-title-1">
        {perso?.titre ?? children}
      </h2>
      {texteSousTitre && <p className="mt-1 text-small text-ink-muted lg:text-body">{texteSousTitre}</p>}
    </div>
  );
}

/* ================================================================== */
/* Prestations                                                         */
/* ================================================================== */

function SectionPrestations({
  page,
  choisie,
  onChoisir,
}: {
  page: Page;
  choisie: PrestationPublique | null;
  onChoisir: (id: string) => void;
}) {
  // Groupes par catégorie, dans l'ordre de la carte de la pro.
  const groupes: Array<{ nom: string | null; prestations: PrestationPublique[] }> = [];
  for (const prestation of page.prestations) {
    const groupe = groupes.find((g) => g.nom === prestation.categorie);
    if (groupe) groupe.prestations.push(prestation);
    else groupes.push({ nom: prestation.categorie, prestations: [prestation] });
  }
  const avecCategories = groupes.some((g) => g.nom);

  return (
    <section id="prestations" aria-labelledby="titre-prestations" className="scroll-mt-20 pt-6 lg:scroll-mt-24 lg:pt-0">
      <TitreSection id="prestations" sousTitre="Choisissez une prestation pour voir les créneaux disponibles.">
        Prestations
      </TitreSection>

      {page.prestations.length === 0 ? (
        <p className="rounded-md border border-dashed border-line bg-raised px-4 py-6 text-center text-ink-muted">
          Aucune prestation n'est proposée en ligne pour le moment.
          {page.telephone && " Vous pouvez contacter directement l'atelier."}
        </p>
      ) : (
        <fieldset className="space-y-6 lg:space-y-10">
          <legend className="sr-only">Prestation souhaitée</legend>
          {groupes.map((groupe) => (
            <div key={groupe.nom ?? "autres"}>
              {avecCategories && (
                <h3 className="mb-2 text-label text-ink-muted lg:mb-3 lg:font-display lg:text-title-2 lg:tracking-normal lg:text-ink">
                  {groupe.nom ?? "Autres prestations"}
                </h3>
              )}
              <div className="space-y-2 lg:space-y-0 lg:divide-y lg:divide-line lg:overflow-hidden lg:rounded-lg lg:border lg:border-line lg:bg-raised">
                {groupe.prestations.map((prestation) => {
                  const active = prestation.id === choisie?.id;
                  const acompte = libelleAcompte(prestation);
                  return (
                    <div key={prestation.id}>
                      <label
                        className={cx(
                          "flex cursor-pointer items-center gap-3 rounded-md bg-raised p-4 transition-colors",
                          "lg:gap-4 lg:rounded-none lg:border-0 lg:px-6 lg:py-5",
                          active
                            ? "border-2 lg:bg-[color:var(--voile)] lg:shadow-[inset_3px_0_0_var(--teinte)]"
                            : "border border-line hover:bg-nude lg:hover:bg-surface",
                        )}
                        style={active ? { borderColor: page.teinte } : undefined}
                      >
                        <input
                          type="radio"
                          name="prestation"
                          checked={active}
                          onChange={() => onChoisir(prestation.id)}
                          className="m-0 h-5 w-5 flex-none"
                          style={{ accentColor: page.teinte }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-ink lg:text-body-lg">{prestation.nom}</span>
                          <span className="block text-small text-ink-muted">
                            {[formatDuree(prestation.dureeMinutes), prestation.description].filter(Boolean).join(" · ")}
                          </span>
                          {acompte && <span className="mt-1 block text-small text-ink-muted">{acompte}</span>}
                          {prestation.promo && <BadgePromo className="mt-1.5" promo={prestation.promo} />}
                        </span>
                        <PrixPromo prixCentimes={prestation.prixCentimes} promo={prestation.promo} className="text-ink lg:text-body-lg" />
                      </label>
                      {active &&
                        prestation.options.map((option) => (
                          <div
                            key={option.id}
                            className="mt-2 flex items-center gap-3 rounded-md px-4 py-3 text-small lg:mt-0 lg:rounded-none lg:px-6 lg:pl-[60px]"
                            style={{ backgroundColor: voile(page.teinte) }}
                          >
                            <span className="min-w-0 flex-1">
                              Option {option.nom.toLowerCase()} · ajoutée à l'étape suivante
                              {option.dureeMinutes > 0 && <span className="text-ink-muted"> · + {formatDuree(option.dureeMinutes)}</span>}
                            </span>
                            <span className="font-semibold tabular-nums">{libelleOption(option.prixCentimes, option.unite)}</span>
                          </div>
                        ))}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </fieldset>
      )}
    </section>
  );
}

/* ================================================================== */
/* Disponibilités                                                      */
/* ================================================================== */

function SectionDisponibilites({
  page,
  prestation,
  jours,
  iso,
  onJour,
}: {
  page: Page;
  prestation: PrestationPublique;
  jours: JourCreneaux[];
  iso: string | null;
  onJour: (iso: string) => void;
}) {
  return (
    <section id="disponibilites" aria-labelledby="titre-disponibilites" className="scroll-mt-20">
      <TitreSection
        id="disponibilites"
        sousTitre={
          <>
            Pour {prestation.nom.toLowerCase()} · {formatDuree(prestation.dureeMinutes)}. Les créneaux tiennent déjà compte de la durée.
          </>
        }
      >
        Prochaines disponibilités
      </TitreSection>
      <CadreGrille couleurAtelier={page.teinte} variante="section">
        <ChoixCreneau page={page} prestation={prestation} jours={jours} iso={iso} onJour={onJour} variante="section" />
      </CadreGrille>
    </section>
  );
}

/** Choix du jour et du créneau : la grille, avec l'apparence choisie en formule Signature. */
function ChoixCreneau({
  page,
  prestation,
  jours,
  iso,
  onJour,
  variante,
}: {
  page: Page;
  prestation: PrestationPublique;
  jours: JourCreneaux[];
  iso: string | null;
  onJour: (iso: string) => void;
  variante: "section" | "panneau";
}) {
  return (
    <GrilleCreneaux
      slug={page.slug}
      prestationId={prestation.id}
      couleurAtelier={page.teinte}
      jours={jours}
      iso={iso}
      onJour={onJour}
      variante={variante}
    />
  );
}

/* ================================================================== */
/* Réalisations                                                        */
/* ================================================================== */

const JOURS_NOUVEAU = 21;
const LIMITE_GRILLE = 6;
const estNouvelle = (r: RealisationPublique) => !!r.creeLe && Date.now() - Date.parse(r.creeLe) < JOURS_NOUVEAU * 86_400_000;
const texteAlt = (page: Page, r: RealisationPublique) => r.legende || `Réalisation de ${page.nomAtelier}`;
/** Texte alternatif des photos, lu par Google Images : la légende, l'atelier et la ville. */
const altPhoto = (page: Page, r: RealisationPublique) =>
  `${r.legende ? `${r.legende}, réalisation de ${page.nomAtelier}` : `Réalisation de ${page.nomAtelier}`}${page.ville ? `, prothésiste ongulaire à ${page.ville}` : ""}`;

function BadgeNouveau({ className }: { className?: string }) {
  // Corail : accent décoratif, texte ink dessus (charte).
  return <span className={cx("rounded-full bg-corail px-2 py-0.5 text-[11px] font-semibold leading-4 text-ink", className)}>Nouveau</span>;
}

function SectionRealisations({ page, onOuvrir }: { page: Page; onOuvrir: (index: number) => void }) {
  const [toutes, setToutes] = useState(false);
  const une = page.realisations.filter((r) => r.aLaUne);
  const autres = page.realisations.filter((r) => !r.aLaUne);
  // 6 photos sur téléphone, 8 sur ordinateur (les deux dernières sont masquées sur petit écran).
  const grille = toutes ? autres : autres.slice(0, LIMITE_GRILLE + 2);
  const indexDe = (r: RealisationPublique) => page.realisations.indexOf(r);
  const total = page.realisations.length;

  return (
    <section id="realisations" aria-labelledby="titre-realisations" className="scroll-mt-20 lg:scroll-mt-24">
      <TitreSection id="realisations" sousTitre={`${total} photo${total > 1 ? "s" : ""} de l'atelier. Touchez une photo pour l'agrandir.`}>
        Réalisations
      </TitreSection>

      {/* À la une : carrousel photo horizontal */}
      {une.length > 0 && (
        <ul
          className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:scroll-px-0 lg:gap-5 lg:px-0"
          aria-label="Réalisations à la une"
        >
          {une.map((r) => (
            <li key={r.id} className="w-[min(78vw,280px)] flex-none snap-start sm:w-[300px]">
              <button
                type="button"
                onClick={() => onOuvrir(indexDe(r))}
                aria-label={`Agrandir : ${texteAlt(page, r)}`}
                className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-nude text-left shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2"
                style={{ backgroundColor: r.couleur }}
              >
                <img
                  src={r.urlVignette}
                  alt={altPhoto(page, r)}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
                <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/75 to-transparent" aria-hidden="true" />
                <span className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3 text-left text-raised">
                  <span className="min-w-0 truncate font-semibold">
                    {r.legende || "Réalisation de l'atelier"}
                  </span>
                  {estNouvelle(r) && <BadgeNouveau />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {grille.length > 0 && (
        <ul className={cx("grid grid-cols-3 gap-2 lg:grid-cols-4 lg:gap-4", une.length > 0 && "mt-4 lg:mt-8")}>
          {grille.map((r, i) => (
            <li key={r.id} className={cx(!toutes && i >= LIMITE_GRILLE && "hidden lg:block")}>
              <button
                type="button"
                onClick={() => onOuvrir(indexDe(r))}
                aria-label={`Agrandir : ${texteAlt(page, r)}`}
                className="group relative block w-full overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2"
                style={{ backgroundColor: r.couleur }}
              >
                <img
                  src={r.urlVignette}
                  alt={altPhoto(page, r)}
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
                {estNouvelle(r) && <BadgeNouveau className="absolute left-2 top-2" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      {autres.length > LIMITE_GRILLE && (
        <button
          type="button"
          onClick={() => setToutes((v) => !v)}
          aria-expanded={toutes}
          className="mt-3 text-small font-semibold underline-offset-2 hover:underline"
          style={{ color: page.teinte }}
        >
          {toutes ? "Afficher moins" : `Voir les ${total} réalisations`}
        </button>
      )}
    </section>
  );
}

/** Visionneuse plein écran : flèches, clavier, glisser du doigt ; lien direct vers la prestation réalisée. */
function Visionneuse({
  page,
  index,
  onIndex,
  onFermer,
}: {
  page: Page;
  index: number;
  onIndex: (index: number) => void;
  onFermer: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const debutToucher = useRef<number | null>(null);
  const photos = page.realisations;
  const n = photos.length;
  const photo = photos[Math.min(index, n - 1)];
  const prestation = photo.prestationId ? page.prestations.find((p) => p.id === photo.prestationId) : undefined;

  useLayoutEffect(() => {
    const dialogue = ref.current;
    if (dialogue && !dialogue.open) dialogue.showModal();
  }, []);

  const aller = (sens: 1 | -1) => onIndex((index + sens + n) % n);
  const boutonNav =
    "absolute top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-raised text-ink shadow-card transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-raised";

  return (
    <dialog
      ref={ref}
      aria-label={`Réalisations de ${page.nomAtelier}`}
      onClose={onFermer}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") aller(1);
        if (e.key === "ArrowLeft") aller(-1);
      }}
      onTouchStart={(e) => {
        debutToucher.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (debutToucher.current === null) return;
        const ecart = e.changedTouches[0].clientX - debutToucher.current;
        if (Math.abs(ecart) > 50 && n > 1) aller(ecart < 0 ? 1 : -1);
        debutToucher.current = null;
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none flex-col bg-ink p-0 text-raised backdrop:bg-ink open:flex"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-small tabular-nums opacity-80" aria-live="polite">
          {index + 1} / {n}
        </p>
        <button
          type="button"
          aria-label="Fermer"
          onClick={() => ref.current?.close()}
          className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-[rgba(255,255,255,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-raised"
        >
          <IconeCroix />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-20">
        <img
          key={photo.id}
          src={photo.url}
          alt={texteAlt(page, photo)}
          className="max-h-full max-w-full rounded-md object-contain"
          style={{ backgroundColor: photo.couleur }}
          width={photo.largeur ?? undefined}
          height={photo.hauteur ?? undefined}
        />
        {n > 1 && (
          <>
            <button type="button" aria-label="Photo précédente" onClick={() => aller(-1)} className={cx(boutonNav, "left-3 hidden sm:flex")}>
              <IconeChevronGauche />
            </button>
            <button type="button" aria-label="Photo suivante" onClick={() => aller(1)} className={cx(boutonNav, "right-3 hidden sm:flex")}>
              <span className="inline-flex rotate-180">
                <IconeChevronGauche />
              </span>
            </button>
          </>
        )}
      </div>

      <div className="mx-auto w-full max-w-[720px] px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
        {photo.legende && <p className="text-body-lg">{photo.legende}</p>}
        {prestation && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-md bg-[rgba(255,255,255,0.08)] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{prestation.nom}</p>
              <p className="text-small tabular-nums opacity-80">
                {formatDuree(prestation.dureeMinutes)} · {formatPrix(prestation.prixCentimes)}
                {prestation.promo && <> au lieu de <s>{formatPrix(prestation.promo.prixInitialCentimes)}</s></>}
              </p>
            </div>
            <Link
              to={lienReservation(page.slug, prestation.id)}
              className="inline-flex h-11 flex-none items-center rounded-md px-4 font-semibold text-on-prune transition-opacity hover:opacity-90"
              style={{ backgroundColor: page.teinte }}
            >
              Réserver
            </Link>
          </div>
        )}
        {n > 1 && <p className="mt-3 text-center text-small opacity-60 sm:hidden">Glissez pour voir les autres photos</p>}
      </div>
    </dialog>
  );
}

/* ================================================================== */
/* Infos pratiques                                                     */
/* ================================================================== */

function SectionInfos({ page }: { page: Page }) {
  const aujourdhui = aujourdhuiIso();
  const jourSemaine = new Date().getDay();
  const limite = decalerJour(aujourdhui, 60);
  const annonces = page.exceptions
    .filter((e) => e.dateDebut <= limite && (e.type === "conges" || e.type === "ouverture" || (e.type === "fermeture" && !e.heureDebut)))
    .slice(0, 3);

  const periode = (debut: string, fin: string) =>
    debut === fin
      ? `le ${jourMois.format(dateDepuisIso(debut))}`
      : `du ${jourMois.format(dateDepuisIso(debut))} au ${jourMois.format(dateDepuisIso(fin))}`;

  const lienCarte =
    page.adresse &&
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([page.adresse, page.codePostal, page.ville].filter(Boolean).join(" "))}`;

  return (
    <section id="infos" aria-labelledby="titre-infos" className="scroll-mt-20 lg:scroll-mt-24">
      <TitreSection id="infos">Infos pratiques</TitreSection>
      <dl className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised lg:grid lg:grid-cols-2 lg:gap-4 lg:divide-y-0 lg:overflow-visible lg:border-0 lg:bg-transparent xl:grid-cols-4">
        <Ligne terme="Lieu">
          <p>{lieuPublic(page) || LIEUX[page.typeLieu]}</p>
          {page.typeLieu !== "deplacement" &&
            (page.adresse ? (
              <p className="mt-1">
                {[page.adresse, page.codePostal].filter(Boolean).join(", ")}
                {lienCarte && (
                  <>
                    {" · "}
                    <a href={lienCarte} target="_blank" rel="noreferrer" className="font-semibold underline-offset-2 hover:underline" style={{ color: page.teinte }}>
                      Itinéraire
                    </a>
                  </>
                )}
              </p>
            ) : (
              <p className="mt-1 text-ink-muted">Adresse exacte envoyée à la confirmation.</p>
            ))}
        </Ligne>

        {page.semaine && (
          <Ligne terme="Horaires">
            <ul className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 tabular-nums">
              {JOURS.map((jour) => {
                const plages = plagesHabituelles(page.semaine!, jour.index);
                const ouvert = plages.length > 0;
                const aujourd = jour.index === jourSemaine;
                return (
                  <li key={jour.index} className={cx("contents", aujourd && "font-semibold")}>
                    <span className={aujourd ? "text-ink" : "text-ink-muted"}>{jour.long}</span>
                    <span className={ouvert ? "text-ink" : "text-ink-muted"}>
                      {ouvert ? plages.map((p) => `${versHeure(p.debut)} – ${versHeure(p.fin)}`).join(", ") : "Fermé"}
                    </span>
                  </li>
                );
              })}
            </ul>
            {annonces.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {annonces.map((e) => (
                  <li key={e.id} className="flex items-start gap-2 rounded-md bg-nude px-3 py-2">
                    <span className="mt-1.5">
                      <PastilleType type={e.type} />
                    </span>
                    <span>
                      {e.type === "conges"
                        ? `En congés ${periode(e.dateDebut, e.dateFin)}`
                        : e.type === "ouverture"
                          ? `Ouverture exceptionnelle ${periode(e.dateDebut, e.dateFin)}${e.heureDebut ? `, ${e.heureDebut} – ${e.heureFin}` : ""}`
                          : `Fermé ${periode(e.dateDebut, e.dateFin)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Ligne>
        )}

        <Ligne terme="Annulation">
          <p>{phraseAnnulation(page)}</p>
          {page.politiqueTexte && <p className="mt-1 text-ink-muted">{page.politiqueTexte}</p>}
          <p className="mt-1 text-ink-muted">Réservation en ligne sans créer de compte.</p>
        </Ligne>

        {(page.telephone || page.instagram) && (
          <Ligne terme="Contact">
            <div className="flex flex-wrap gap-2">
              {page.telephone && (
                <a
                  href={`tel:${page.telephone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 font-semibold tabular-nums transition-colors hover:bg-nude"
                >
                  <IconeTelephone taille={16} />
                  {page.telephone}
                </a>
              )}
              {page.instagram && (
                <a
                  href={`https://instagram.com/${page.instagram.replace(/^@/, "")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 font-semibold transition-colors hover:bg-nude"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <path d="M17.5 6.5h.01" />
                  </svg>
                  @{page.instagram.replace(/^@/, "")}
                </a>
              )}
            </div>
          </Ligne>
        )}
      </dl>
    </section>
  );
}

function Ligne({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-4 text-small sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4 lg:block lg:rounded-lg lg:border lg:border-line lg:bg-raised lg:p-6">
      <dt className="text-label text-ink-muted sm:pt-0.5 lg:mb-3 lg:pt-0 lg:font-display lg:text-title-2 lg:tracking-normal lg:text-ink">{terme}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

/* ================================================================== */
/* Réservation : carte (desktop) et barre fixe (mobile)                */
/* ================================================================== */

function BoutonReserver({ page, prestation, pleineLargeur }: { page: Page; prestation: PrestationPublique; pleineLargeur?: boolean }) {
  const { grille } = useApparenceGrille();
  return (
    <Link
      to={lienReservation(page.slug, prestation.id)}
      className={cx(
        "inline-flex h-12 items-center justify-center rounded-md px-5 font-semibold text-on-prune transition-opacity hover:opacity-90",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2",
        pleineLargeur && "w-full",
      )}
      style={{ backgroundColor: page.teinte }}
    >
      {boutonGrille(grille)}
    </Link>
  );
}

function BarreMobile({ page, prestation }: { page: Page; prestation: PrestationPublique | null }) {
  if (!prestation) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-raised px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 lg:hidden">
      <div className="mx-auto flex max-w-[1080px] items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-small text-ink-muted">
            {prestation.nom} · {formatDuree(prestation.dureeMinutes)}
          </p>
          <PrixPromo prixCentimes={prestation.prixCentimes} promo={prestation.promo} />
        </div>
        <Ecrire proId={page.proId} nom={page.nomAtelier} variante="rond" infobulle="dessus" />
        <BoutonReserver page={page} prestation={prestation} />
      </div>
    </div>
  );
}

/* ================================================================== */
/* États                                                               */
/* ================================================================== */

function Introuvable() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-4">
      <div className="relative w-full max-w-md overflow-hidden rounded-lg bg-nude p-8 pb-32 text-center">
        <h1 className="font-display text-title-1 text-ink">Page introuvable</h1>
        <p className="mt-2 text-ink">Cette page n'existe pas ou n'est plus en ligne. Vérifiez le lien qu'on vous a transmis.</p>
        <Link to="/" className="mt-5 inline-flex h-12 items-center rounded-md bg-prune px-5 font-semibold text-on-prune">
          Trouver un professionnel
        </Link>
        <div aria-hidden="true" className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-end gap-2.5">
          {["h-[60px] bg-prune", "h-[84px] bg-corail", "h-[74px] bg-prune", "h-[52px] bg-prune-soft"].map((c) => (
            <span key={c} className={cx("w-[22px] rounded-t-full", c)} />
          ))}
        </div>
      </div>
    </main>
  );
}

