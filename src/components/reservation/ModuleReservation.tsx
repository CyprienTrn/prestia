import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode, type RefObject } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgePromo, PrixPromo } from "@/components/promotions/PrixPromo";
import { formatDuree, formatPrix } from "@/lib/affichage";
import type { PagePublique, PersonneEquipe, PrestationPublique } from "@/lib/pagePubliqueService";
import {
  QUANTITE_MAX_ONGLES,
  conditionsAnnulation,
  creneauDepuisTexte,
  creneauLibre,
  detailReservation,
  fichierAgenda,
  heure,
  instantDe,
  joursPour,
  libelleCreneau,
  libelleJourCourt,
  libelleJourLong,
  libelleMois,
  lieu,
  moments,
  nettoyerChoix,
  numeroJour,
  personnesPour,
  type ChoixOption,
  type Creneau,
  type Detail,
} from "@/lib/reservation";
import { ErreurReservation, chargerReservation, cleReservation, reserver as reserverEnLigne, type DemandeReservation, type RendezVousConfirme } from "@/lib/reservationService";

/**
 * Parcours de réservation complet, autonome : il ne dépend ni du routeur ni de la session.
 * Il peut donc être affiché dans la page /pros/:slug/reserver, ou plus tard dans un widget
 * intégré à un autre site (voir README.md de ce dossier).
 */

export type Etape = "prestation" | "creneau" | "coordonnees" | "confirme";
export type EtatReservation = {
  prestationId: string | null;
  creneau: Creneau | null;
  options: ChoixOption[];
  etape: Etape;
  /** Personne choisie ; null : « Peu importe ». */
  collaborateur: string | null;
};
export type Coordonnees = { prenom: string; nom: string; email: string; telephone: string; note: string };

/** Ce qui est affiché (réglé par le widget ; la page de réservation garde les valeurs par défaut). */
export type PresentationReservation = {
  titre: string;
  /** Sous le titre ; vide : le nom de l'atelier. */
  sousTitre: string;
  enTete: boolean;
  etapes: boolean;
  /** Récapitulatif à côté du parcours sur les écrans larges. */
  recapitulatif: boolean;
  /** Prestations proposées ; vide : toutes. */
  prestations: string[];
  durees: boolean;
  descriptions: boolean;
  promos: boolean;
  categories: boolean;
  /** Texte ajouté à la confirmation. */
  messageConfirmation: string;
};

export const PRESENTATION_DEFAUT: PresentationReservation = {
  titre: "Réserver",
  sousTitre: "",
  enTete: true,
  etapes: true,
  recapitulatif: true,
  prestations: [],
  durees: true,
  descriptions: true,
  promos: true,
  categories: true,
  messageConfirmation: "",
};

const PresentationContexte = createContext<PresentationReservation>(PRESENTATION_DEFAUT);
const usePresentation = () => useContext(PresentationContexte);

/** Seulement les prestations choisies (toutes si le choix n'en garde aucune encore proposée). */
function prestationsAffichees(page: PagePublique, choix: string[]): PagePublique {
  if (choix.length === 0) return page;
  const gardees = page.prestations.filter((p) => choix.includes(p.id));
  return gardees.length > 0 ? { ...page, prestations: gardees } : page;
}

type Props = {
  slug: string;
  /** Prestation, créneau (ISO) et options venus de l'adresse ou du site d'accueil. */
  prestationId?: string | null;
  creneau?: string | null;
  options?: ChoixOption[];
  /** Personne de l'équipe choisie d'avance (lien « Réserver avec Léa »). */
  collaborateur?: string | null;
  /** Coordonnées déjà connues (client connecté). */
  client?: Partial<Coordonnees>;
  /** Retour vers la page du professionnel : lien simple, ou action (navigation de l'application). */
  lienRetour?: string;
  onRetour?: () => void;
  /** Affiché dans une autre page (widget) : rien n'est fixé à l'écran. */
  integre?: boolean;
  onChange?: (etat: EtatReservation) => void;
  onConfirme?: (rdv: RendezVousConfirme) => void;
  /** Ce qui est affiché (widget). */
  presentation?: Partial<PresentationReservation>;
  /** Réservation (widget : par sa propre fonction ; aperçu : simulée). Par défaut : reserver_en_ligne. */
  reserver?: (d: DemandeReservation) => Promise<RendezVousConfirme>;
  /** Après la confirmation : « Prendre un autre rendez-vous ». */
  onRecommencer?: () => void;
};

export function ModuleReservation(props: Props) {
  const presentation = useMemo(() => ({ ...PRESENTATION_DEFAUT, ...props.presentation }), [props.presentation]);
  return (
    <PresentationContexte.Provider value={presentation}>
      <Chargement {...props} />
    </PresentationContexte.Provider>
  );
}

function Chargement(props: Props) {
  const presentation = usePresentation();
  const { data: brute, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: cleReservation(props.slug),
    queryFn: () => chargerReservation(props.slug),
    staleTime: 30_000,
  });
  const page = useMemo(() => (brute ? prestationsAffichees(brute, presentation.prestations) : brute), [brute, presentation.prestations]);

  if (isLoading) {
    return (
      <Cadre integre={props.integre}>
        <p role="status" className="py-16 text-center text-ink-muted">
          Chargement des disponibilités…
        </p>
      </Cadre>
    );
  }
  if (error) {
    return (
      <Cadre integre={props.integre}>
        <Message titre="La réservation n'a pas pu se charger">
          Vérifiez votre connexion puis réessayez.
          <button type="button" className={boutonSecondaire + " mt-4"} onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? "Nouvelle tentative…" : "Réessayer"}
          </button>
        </Message>
      </Cadre>
    );
  }
  if (!page) {
    return (
      <Cadre integre={props.integre}>
        <Message titre="Professionnel introuvable">Cette page de réservation n'existe pas ou n'est plus en ligne.</Message>
      </Cadre>
    );
  }
  if (page.prestations.length === 0) {
    return (
      <Cadre integre={props.integre}>
        <Message titre="Aucune prestation réservable en ligne">{page.nomAtelier} ne propose pas encore de réservation en ligne.</Message>
      </Cadre>
    );
  }
  return <Parcours key={page.proId} page={page} {...props} />;
}

/* ================================================================== */
/* Parcours                                                            */
/* ================================================================== */

const ETAPES: Array<{ etape: Exclude<Etape, "confirme">; libelle: string }> = [
  { etape: "prestation", libelle: "Prestation" },
  { etape: "creneau", libelle: "Date et heure" },
  { etape: "coordonnees", libelle: "Vos coordonnées" },
];

function etatDepart(page: PagePublique, props: Props) {
  const maintenant = new Date();
  const prestation =
    page.prestations.find((p) => p.id === props.prestationId) ?? (page.prestations.length === 1 ? page.prestations[0] : null);
  const options = prestation ? nettoyerChoix(prestation, props.options ?? []) : [];
  const collaborateur =
    prestation && props.collaborateur && personnesPour(page, prestation.id).some((p) => p.id === props.collaborateur) ? props.collaborateur : null;
  let creneau: Creneau | null = null;
  let alerte: string | null = null;
  const demande = creneauDepuisTexte(props.creneau);
  if (prestation && demande) {
    const jours = joursPour(page, prestation, detailReservation(prestation, options).dureeMinutes, collaborateur, undefined, maintenant);
    if (jours && creneauLibre(demande, jours)) creneau = demande;
    else alerte = "Le créneau choisi n'est plus disponible. Choisissez-en un autre.";
  }
  const etape: Etape = !prestation ? "prestation" : creneau ? "coordonnees" : "creneau";
  return { prestationId: prestation?.id ?? null, options, creneau, alerte, etape, collaborateur };
}

function Parcours({ page, ...props }: Props & { page: PagePublique }) {
  const queryClient = useQueryClient();
  const presentation = usePresentation();
  const reserver = props.reserver ?? reserverEnLigne;
  const [depart] = useState(() => etatDepart(page, props));
  const [prestationId, setPrestationId] = useState<string | null>(depart.prestationId);
  const [options, setOptions] = useState<ChoixOption[]>(depart.options);
  const [creneau, setCreneau] = useState<Creneau | null>(depart.creneau);
  const [collaborateur, setCollaborateur] = useState<string | null>(depart.collaborateur);
  const [etape, setEtape] = useState<Etape>(depart.etape);
  const [alerte, setAlerte] = useState<string | null>(depart.alerte);
  const [confirme, setConfirme] = useState<RendezVousConfirme | null>(null);
  const [coord, setCoord] = useState<Coordonnees>({ prenom: "", nom: "", email: "", telephone: "", note: "", ...props.client });
  const haut = useRef<HTMLDivElement>(null);

  const prestation = page.prestations.find((p) => p.id === prestationId) ?? null;
  const detail = prestation ? detailReservation(prestation, options) : null;
  const duree = detail?.dureeMinutes ?? null;
  // null : disponibilités non calculables (horaires ou rendez-vous illisibles).
  const joursCalcules = useMemo(
    () => (prestation && duree !== null ? joursPour(page, prestation, duree, collaborateur) : null),
    [page, prestation, duree, collaborateur],
  );
  const jours = useMemo(() => joursCalcules ?? [], [joursCalcules]);
  const personnes = useMemo(() => (prestation ? personnesPour(page, prestation.id) : []), [page, prestation]);
  const personneChoisie = personnes.find((p) => p.id === collaborateur) ?? null;

  // Une option qui allonge la prestation peut rendre le créneau choisi impossible.
  useEffect(() => {
    if (creneau && jours.length > 0 && !creneauLibre(creneau, jours)) {
      setCreneau(null);
      setAlerte("Avec ces options, le créneau choisi ne tient plus. Choisissez-en un autre.");
      if (etape === "coordonnees") setEtape("creneau");
    }
  }, [creneau, jours, etape]);

  // L'application peut refléter l'état dans l'adresse (lien partageable, retour arrière).
  const { onChange } = props;
  useEffect(() => {
    onChange?.({ prestationId, creneau, options, etape, collaborateur });
  }, [onChange, prestationId, creneau, options, etape, collaborateur]);

  const allerA = (suivante: Etape) => {
    setEtape(suivante);
    const element = haut.current;
    if (element && element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: "start" });
  };

  const reservation = useMutation({
    mutationFn: () =>
      reserver({ slug: page.slug, prestationId: prestationId!, debut: instantDe(creneau!), options, collaborateurId: collaborateur, ...coord }),
    onSuccess: (rdv) => {
      setConfirme(rdv);
      setAlerte(null);
      allerA("confirme");
      void queryClient.invalidateQueries({ queryKey: cleReservation(props.slug) });
      props.onConfirme?.(rdv);
    },
    onError: (e) => {
      if (!(e instanceof ErreurReservation)) return setAlerte("La réservation n'a pas pu aboutir. Réessayez dans un instant.");
      setAlerte(e.message);
      if (e.creneauEnCause) {
        setCreneau(null);
        allerA("creneau");
        void queryClient.invalidateQueries({ queryKey: cleReservation(props.slug) });
      } else if (e.code === "collaborateur_introuvable") {
        setCollaborateur(null);
        setCreneau(null);
        allerA("creneau");
        void queryClient.invalidateQueries({ queryKey: cleReservation(props.slug) });
      } else if (e.code === "option_inconnue" || e.code === "prestation_introuvable") {
        allerA("prestation");
        void queryClient.invalidateQueries({ queryKey: cleReservation(props.slug) });
      }
    },
  });

  const choisirPrestation = (id: string) => {
    if (id === prestationId) return;
    setPrestationId(id);
    setOptions([]);
    setCreneau(null);
    // La personne choisie ne fait peut-être pas cette prestation.
    if (collaborateur && !personnesPour(page, id).some((p) => p.id === collaborateur)) setCollaborateur(null);
  };

  const choisirPersonne = (id: string | null) => {
    if (id === collaborateur) return;
    setCollaborateur(id);
    if (creneau && prestation && duree !== null) {
      const siens = joursPour(page, prestation, duree, id);
      if (!siens || !creneauLibre(creneau, siens)) {
        const avec = personnes.find((p) => p.id === id);
        setCreneau(null);
        setAlerte(avec ? `${avec.prenom} n'est pas libre à ce moment-là. Choisissez un autre créneau.` : null);
      }
    }
  };

  const style = { "--teinte": page.teinte } as CSSProperties;

  if (etape === "confirme" && confirme && prestation && detail) {
    return (
      <Cadre integre={props.integre} style={style} refHaut={haut}>
        <Confirmation
          page={page}
          rdv={confirme}
          detail={detail}
          avecEquipe={personnes.length > 1}
          lienRetour={props.lienRetour}
          onRetour={props.onRetour}
          onRecommencer={props.onRecommencer}
        />
      </Cadre>
    );
  }

  const action = (() => {
    if (etape === "prestation") return { libelle: "Choisir un créneau", actif: !!prestation, faire: () => (setAlerte(null), allerA("creneau")) };
    if (etape === "creneau") return { libelle: "Continuer", actif: !!creneau, faire: () => (setAlerte(null), allerA("coordonnees")) };
    return { libelle: reservation.isPending ? "Réservation…" : "Confirmer le rendez-vous", actif: !reservation.isPending, formulaire: "formulaire-coordonnees" };
  })();

  return (
    <Cadre integre={props.integre} style={style} refHaut={haut}>
      {presentation.enTete && <EnTete page={page} lienRetour={props.lienRetour} onRetour={props.onRetour} />}
      {presentation.etapes && (
        <Etapes etape={etape} accessibles={{ prestation: true, creneau: !!prestation, coordonnees: !!prestation && !!creneau }} onAller={allerA} />
      )}

      <div className={cx("grid items-start gap-8", (presentation.enTete || presentation.etapes) && "mt-6", presentation.recapitulatif && "lg:grid-cols-[minmax(0,1fr)_360px]")}>
        <div className="min-w-0">
          {alerte && (
            <p role="alert" className="mb-5 rounded-md border border-line bg-raised px-4 py-3 text-small text-alerte">
              {alerte}
            </p>
          )}
          {etape !== "prestation" && prestation && detail && (
            <RecapitulatifMobile
              cacheLarge={presentation.recapitulatif}
              page={page}
              prestation={prestation}
              detail={detail}
              creneau={creneau}
              personne={personnes.length > 1 ? (personneChoisie?.prenom ?? "Peu importe") : null}
            />
          )}

          {etape === "prestation" && (
            <ChoixPrestation page={page} choisie={prestationId} options={options} onChoisir={choisirPrestation} onOptions={setOptions} />
          )}
          {etape === "creneau" && prestation && detail && (
            <>
              {personnes.length > 1 && <ChoixPersonne personnes={personnes} choisie={collaborateur} onChoisir={choisirPersonne} />}
              <ChoixCreneau
                key={collaborateur ?? "equipe"}
                page={page}
                prestation={prestation}
                detail={detail}
                jours={joursCalcules ? jours : null}
                creneau={creneau}
                personne={personneChoisie}
                onChoisir={(c) => {
                  setCreneau(c);
                  setAlerte(null);
                }}
              />
            </>
          )}
          {etape === "coordonnees" && prestation && creneau && (
            <FormulaireCoordonnees
              page={page}
              coord={coord}
              onChange={setCoord}
              onValide={() => reservation.mutate()}
              erreurServeur={reservation.error instanceof ErreurReservation && reservation.error.code === "coordonnees_invalides"}
            />
          )}
        </div>

        {presentation.recapitulatif &&
          (prestation && detail ? (
            <aside aria-label="Votre réservation" className="hidden lg:sticky lg:top-6 lg:block">
              <Recapitulatif
                page={page}
                prestation={prestation}
                detail={detail}
                creneau={creneau}
                personne={personnes.length > 1 ? (personneChoisie?.prenom ?? "Peu importe") : null}
                onModifier={allerA}
              />
              <BoutonAction {...action} className="mt-4 w-full" />
            </aside>
          ) : (
            <aside aria-label="Votre réservation" className="hidden rounded-lg border border-dashed border-line p-6 text-small text-ink-muted lg:block">
              Choisissez une prestation pour voir le détail de votre réservation.
            </aside>
          ))}
      </div>

      {/* Téléphone : récapitulatif du prix et action principale en bas de l'écran (dans la page si intégré). */}
      <div
        className={cx(
          "z-20 -mx-4 mt-8 border-t border-line bg-raised px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3",
          presentation.recapitulatif && "lg:hidden",
          props.integre ? "sticky bottom-0" : "fixed inset-x-0 bottom-0 mx-0",
        )}
      >
        <div className="mx-auto flex max-w-[1080px] items-center gap-3">
          <div className="min-w-0 flex-1">
            {prestation && detail ? (
              <>
                <p className="truncate text-small text-ink-muted first-letter:uppercase">
                  {creneau ? libelleCreneau(creneau) : presentation.durees ? `${prestation.nom} · ${formatDuree(detail.dureeMinutes)}` : prestation.nom}
                </p>
                <PrixPromo prixCentimes={detail.prixCentimes} promo={promoDe(prestation, detail)} />
              </>
            ) : (
              <p className="text-small text-ink-muted">Choisissez une prestation</p>
            )}
          </div>
          <BoutonAction {...action} />
        </div>
      </div>
      {!props.integre && <div aria-hidden="true" className={cx("h-24", presentation.recapitulatif && "lg:hidden")} />}
    </Cadre>
  );
}

const promoDe = (prestation: PrestationPublique, detail: Detail) =>
  prestation.promo && detail.prixInitialCentimes !== null ? { ...prestation.promo, prixInitialCentimes: detail.prixInitialCentimes } : null;

/* ================================================================== */
/* Habillage                                                           */
/* ================================================================== */

const cx = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");
const boutonSecondaire =
  "pr-bouton inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line bg-raised px-5 font-semibold text-ink transition-colors hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] disabled:opacity-50";

function Cadre({ children, integre, style, refHaut }: { children: ReactNode; integre?: boolean; style?: CSSProperties; refHaut?: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={refHaut} data-prestia-reservation="" style={style} className={cx("bg-surface text-ink", integre ? "px-4 py-6" : "min-h-dvh")}>
      <div className={cx("mx-auto max-w-[1080px]", !integre && "px-4 pb-10 pt-6 sm:px-6 lg:pt-10")}>{children}</div>
    </div>
  );
}

function Message({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <h1 className="font-display text-title-1 text-ink">{titre}</h1>
      <div className="mt-3 flex flex-col items-center text-ink-muted">{children}</div>
    </div>
  );
}

function BoutonAction({ libelle, actif, faire, formulaire, className }: { libelle: string; actif: boolean; faire?: () => void; formulaire?: string; className?: string }) {
  return (
    <button
      type={formulaire ? "submit" : "button"}
      form={formulaire}
      onClick={faire}
      disabled={!actif}
      className={cx(
        "pr-bouton inline-flex h-12 flex-none items-center justify-center rounded-full bg-[color:var(--teinte)] px-6 font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--teinte)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
    >
      {libelle}
    </button>
  );
}

function LienRetour({ lienRetour, onRetour, children, className }: { lienRetour?: string; onRetour?: () => void; children: ReactNode; className?: string }) {
  if (onRetour) {
    return (
      <button type="button" onClick={onRetour} className={className}>
        {children}
      </button>
    );
  }
  if (!lienRetour) return null;
  return (
    <a href={lienRetour} className={className}>
      {children}
    </a>
  );
}

function EnTete({ page, lienRetour, onRetour }: { page: PagePublique; lienRetour?: string; onRetour?: () => void }) {
  const { titre, sousTitre } = usePresentation();
  return (
    <div className="flex items-center gap-3">
      <LienRetour
        lienRetour={lienRetour}
        onRetour={onRetour}
        className="inline-flex size-11 flex-none items-center justify-center rounded-full border border-line bg-raised text-ink no-underline transition-colors hover:bg-nude"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        <span className="sr-only">Retour à la page de {page.nomAtelier}</span>
      </LienRetour>
      <div className="min-w-0">
        <p className="truncate text-small text-ink-muted">{sousTitre.trim() || page.nomAtelier}</p>
        <h1 className="font-display text-title-1 leading-tight text-ink">{titre.trim() || PRESENTATION_DEFAUT.titre}</h1>
      </div>
    </div>
  );
}

function Etapes({
  etape,
  accessibles,
  onAller,
}: {
  etape: Etape;
  accessibles: Record<Exclude<Etape, "confirme">, boolean>;
  onAller: (e: Etape) => void;
}) {
  const position = ETAPES.findIndex((e) => e.etape === etape);
  return (
    <nav aria-label="Étapes de la réservation" className="mt-6">
      <ol className="flex items-center gap-2 overflow-x-auto">
        {ETAPES.map((e, i) => {
          const courante = e.etape === etape;
          const faite = i < position;
          return (
            <li key={e.etape} className="flex flex-none items-center gap-2">
              {i > 0 && <span aria-hidden="true" className={cx("h-px w-5 sm:w-8", faite || courante ? "bg-[color:var(--teinte)]" : "bg-line")} />}
              <button
                type="button"
                aria-current={courante ? "step" : undefined}
                disabled={!accessibles[e.etape] || courante}
                onClick={() => onAller(e.etape)}
                className={cx(
                  "inline-flex h-9 items-center gap-2 rounded-full pl-1 pr-3 text-small transition-colors disabled:cursor-default",
                  courante ? "bg-raised font-semibold text-ink shadow-card" : faite ? "text-ink hover:bg-raised" : "text-ink-muted",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    "flex size-7 items-center justify-center rounded-full text-label tabular-nums",
                    courante || faite ? "bg-[color:var(--teinte)] text-white" : "border border-line bg-raised",
                  )}
                >
                  {faite ? "✓" : i + 1}
                </span>
                <span className={cx(!courante && "hidden sm:inline")}>{e.libelle}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ================================================================== */
/* Étape 1 : prestation et options                                     */
/* ================================================================== */

function ChoixPrestation({
  page,
  choisie,
  options,
  onChoisir,
  onOptions,
}: {
  page: PagePublique;
  choisie: string | null;
  options: ChoixOption[];
  onChoisir: (id: string) => void;
  onOptions: (o: ChoixOption[]) => void;
}) {
  const { durees, descriptions, promos, categories } = usePresentation();
  const groupes = useMemo(() => {
    if (!categories) return [{ nom: "", prestations: page.prestations }];
    const noms = [...new Set(page.prestations.map((p) => p.categorie ?? ""))];
    return noms.map((nom) => ({ nom, prestations: page.prestations.filter((p) => (p.categorie ?? "") === nom) }));
  }, [page.prestations, categories]);
  const nom = useId();

  return (
    <section aria-labelledby={`${nom}-titre`}>
      <h2 id={`${nom}-titre`} className="font-display text-title-2 text-ink">
        Quelle prestation ?
      </h2>
      <div className="mt-4 space-y-6">
        {groupes.map((g) => (
          <fieldset key={g.nom || "sans-categorie"}>
            {g.nom && groupes.length > 1 && <legend className="mb-2 text-label uppercase tracking-[0.14em] text-ink-muted">{g.nom}</legend>}
            <div className="space-y-2">
              {g.prestations.map((p) => {
                const active = p.id === choisie;
                const detail = detailReservation(p, active ? options : []);
                return (
                  <div
                    key={p.id}
                    className={cx(
                      "overflow-hidden rounded-lg border bg-raised transition-colors",
                      active ? "border-[color:var(--teinte)] shadow-card" : "border-line hover:border-ink-muted",
                    )}
                  >
                    <label className="flex cursor-pointer items-start gap-3 p-4">
                      <input
                        type="radio"
                        name={nom}
                        checked={active}
                        onChange={() => onChoisir(p.id)}
                        className="mt-1 size-4 flex-none accent-[color:var(--teinte)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-ink">{p.nom}</span>
                        {(durees || (descriptions && p.description)) && (
                          <span className="block text-small text-ink-muted">
                            {[durees && formatDuree(p.dureeMinutes), descriptions && p.description].filter(Boolean).join(" · ")}
                          </span>
                        )}
                        {promos && p.promo && <BadgePromo className="mt-1.5" promo={p.promo} />}
                      </span>
                      <PrixPromo prixCentimes={p.prixCentimes} promo={p.promo} />
                    </label>
                    {active && p.options.length > 0 && (
                      <ChoixOptions prestation={p} options={options} onOptions={onOptions} detail={detail} />
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </section>
  );
}

function ChoixOptions({ prestation, options, onOptions, detail }: { prestation: PrestationPublique; options: ChoixOption[]; onOptions: (o: ChoixOption[]) => void; detail: Detail }) {
  const quantiteDe = (id: string) => options.find((o) => o.id === id)?.quantite ?? 0;
  const regler = (id: string, quantite: number) =>
    onOptions(quantite <= 0 ? options.filter((o) => o.id !== id) : options.some((o) => o.id === id) ? options.map((o) => (o.id === id ? { id, quantite } : o)) : [...options, { id, quantite }]);

  return (
    <fieldset className="border-t border-line bg-surface px-4 py-3">
      <legend className="sr-only">Options pour {prestation.nom}</legend>
      <p className="text-label uppercase tracking-[0.14em] text-ink-muted">Options</p>
      <ul className="mt-2 space-y-1">
        {prestation.options.map((o) => {
          const quantite = quantiteDe(o.id);
          const parOngle = o.unite === "ongle";
          return (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={quantite > 0}
                  onChange={(e) => regler(o.id, e.target.checked ? 1 : 0)}
                  className="mt-1 size-4 flex-none accent-[color:var(--teinte)]"
                />
                <span className="min-w-0">
                  <span className="block text-ink">{o.nom}</span>
                  <span className="block text-small text-ink-muted">
                    {[`+ ${formatPrix(o.prixCentimes)}${parOngle ? " par ongle" : ""}`, o.dureeMinutes > 0 && `+ ${formatDuree(o.dureeMinutes)}${parOngle ? " par ongle" : ""}`, o.description]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </label>
              {parOngle && quantite > 0 && (
                <span className="flex items-center gap-1" role="group" aria-label={`Nombre d'ongles pour ${o.nom}`}>
                  <button type="button" className={pastille} aria-label={`Un ongle de moins pour ${o.nom}`} disabled={quantite <= 1} onClick={() => regler(o.id, quantite - 1)}>
                    −
                  </button>
                  <span aria-live="polite" className="w-16 text-center text-small tabular-nums">
                    {quantite} ongle{quantite > 1 ? "s" : ""}
                  </span>
                  <button
                    type="button"
                    className={pastille}
                    aria-label={`Un ongle de plus pour ${o.nom}`}
                    disabled={quantite >= QUANTITE_MAX_ONGLES}
                    onClick={() => regler(o.id, quantite + 1)}
                  >
                    +
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {detail.options.length > 0 && (
        <p className="mt-2 text-small text-ink-muted">
          Avec vos options : {formatDuree(detail.dureeMinutes)} · <span className="font-semibold text-ink">{formatPrix(detail.prixCentimes)}</span>
        </p>
      )}
    </fieldset>
  );
}

const pastille =
  "flex size-8 items-center justify-center rounded-full border border-line bg-raised text-ink transition-colors hover:bg-nude disabled:opacity-40";

/* ================================================================== */
/* Étape 2 : avec qui, date et heure                                   */
/* ================================================================== */

/** Pastille de couleur avec l'initiale d'une personne de l'équipe. */
function Initiale({ personne, taille = 28 }: { personne: PersonneEquipe; taille?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex flex-none items-center justify-center rounded-full font-semibold text-white"
      style={{ backgroundColor: personne.couleur, width: taille, height: taille, fontSize: taille * 0.45 }}
    >
      {personne.prenom.charAt(0).toUpperCase()}
    </span>
  );
}

function ChoixPersonne({
  personnes,
  choisie,
  onChoisir,
}: {
  personnes: PersonneEquipe[];
  choisie: string | null;
  onChoisir: (id: string | null) => void;
}) {
  const choix: Array<{ id: string | null; libelle: string; personne?: PersonneEquipe }> = [
    { id: null, libelle: "Peu importe" },
    ...personnes.map((p) => ({ id: p.id, libelle: p.prenom, personne: p })),
  ];
  return (
    <div className="mb-8">
      <Section titre="Avec qui ?" sousTitre="« Peu importe » montre tous les créneaux libres de l'équipe.">
        <div role="radiogroup" aria-label="Avec qui" className="flex flex-wrap gap-2">
          {choix.map((c) => {
            const actif = c.id === choisie;
            return (
              <button
                key={c.id ?? "peu-importe"}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => onChoisir(c.id)}
                className={cx(
                  "inline-flex h-11 items-center gap-2 rounded-full border pl-1.5 pr-4 font-semibold transition-colors",
                  actif ? "border-[color:var(--teinte)] bg-[color:var(--teinte)] text-white" : "border-line bg-raised text-ink hover:border-ink-muted",
                  !c.personne && "pl-4",
                )}
              >
                {c.personne && <Initiale personne={c.personne} />}
                {c.libelle}
              </button>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function ChoixCreneau({
  page,
  prestation,
  detail,
  jours,
  creneau,
  personne,
  onChoisir,
}: {
  page: PagePublique;
  prestation: PrestationPublique;
  detail: Detail;
  jours: Array<{ iso: string; creneaux: number[] }> | null;
  creneau: Creneau | null;
  /** Personne choisie (équipe) ; null : toute l'équipe, ou salon sans équipe. */
  personne?: PersonneEquipe | null;
  onChoisir: (c: Creneau) => void;
}) {
  const { durees } = usePresentation();
  const premierLibre = jours?.find((j) => j.creneaux.length > 0) ?? null;
  const [jourVu, setJourVu] = useState<string | null>(creneau?.jour ?? premierLibre?.iso ?? null);
  const bande = useRef<HTMLDivElement>(null);
  const jour = jours?.find((j) => j.iso === jourVu) ?? jours?.[0] ?? null;

  // Le jour choisi reste visible dans la bande des jours.
  useEffect(() => {
    bande.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [jourVu]);

  if (!jours) {
    return (
      <Section titre="Quand ?">
        <p className="rounded-lg bg-nude p-5 text-ink">
          Les disponibilités de {page.nomAtelier} ne sont pas consultables en ligne pour le moment.
          {page.telephone ? ` Contactez ce professionnel au ${page.telephone}.` : " Contactez ce professionnel pour prendre rendez-vous."}
        </p>
      </Section>
    );
  }
  if (!premierLibre) {
    return (
      <Section titre="Quand ?">
        <p className="rounded-lg bg-nude p-5 text-ink">
          Plus aucun créneau libre {personne ? `avec ${personne.prenom} ` : ""}pour « {prestation.nom} » dans les {page.horizonJours} prochains jours.
          {personne ? " Choisissez « Peu importe » pour voir les créneaux du reste de l'équipe." : page.telephone ? ` Contactez ${page.nomAtelier} au ${page.telephone}.` : ""}
        </p>
      </Section>
    );
  }

  const defiler = (sens: 1 | -1) => bande.current?.scrollBy?.({ left: sens * bande.current.clientWidth * 0.8, behavior: "smooth" });
  const suivantLibre = jour ? jours.find((j) => j.iso > jour.iso && j.creneaux.length > 0) : null;

  return (
    <Section titre="Quand ?" sousTitre={`${prestation.nom}${detail.options.length > 0 ? " avec options" : ""}${durees ? ` · ${formatDuree(detail.dureeMinutes)}` : ""}`}>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Jours précédents" className={cx(pastille, "hidden size-10 flex-none sm:flex")} onClick={() => defiler(-1)}>
          ‹
        </button>
        <div ref={bande} role="group" aria-label="Jours" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
          {jours.map((j, i) => {
            const actif = j.iso === jour?.iso;
            const libre = j.creneaux.length > 0;
            return (
              <button
                key={j.iso}
                type="button"
                aria-pressed={actif}
                aria-label={`${libelleJourLong(j.iso)}, ${libre ? `${j.creneaux.length} créneau${j.creneaux.length > 1 ? "x" : ""}` : "complet ou fermé"}`}
                disabled={!libre}
                onClick={() => setJourVu(j.iso)}
                className={cx(
                  "flex h-[76px] w-[62px] flex-none snap-start flex-col items-center justify-center rounded-md border text-center transition-colors",
                  actif && "border-[color:var(--teinte)] bg-[color:var(--teinte)] text-white",
                  !actif && libre && "border-line bg-raised text-ink hover:border-ink-muted",
                  !libre && "cursor-not-allowed border-transparent bg-nude text-ink-muted",
                )}
              >
                <span className="text-label capitalize">{libelleJourCourt(j.iso).replace(".", "")}</span>
                <span className={cx("text-title-2 font-semibold leading-tight tabular-nums", !libre && "line-through opacity-60")}>{numeroJour(j.iso)}</span>
                <span className="text-[11px] leading-none opacity-80">{i === 0 || numeroJour(j.iso) === 1 ? libelleMois(j.iso) : libre ? "•" : ""}</span>
              </button>
            );
          })}
        </div>
        <button type="button" aria-label="Jours suivants" className={cx(pastille, "hidden size-10 flex-none sm:flex")} onClick={() => defiler(1)}>
          ›
        </button>
      </div>

      {jour && (
        <div className="mt-5">
          <h3 className="font-semibold text-ink first-letter:uppercase">{libelleJourLong(jour.iso)}</h3>
          {jour.creneaux.length === 0 ? (
            <div className="mt-3 rounded-lg bg-nude p-4 text-ink">
              Aucun créneau libre ce jour-là.
              {suivantLibre && (
                <button type="button" className="ml-1 font-semibold underline underline-offset-2" onClick={() => setJourVu(suivantLibre.iso)}>
                  Voir le {libelleJourLong(suivantLibre.iso)}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              {moments(jour.creneaux).map((m) => (
                <div key={m.titre}>
                  <p className="text-label uppercase tracking-[0.14em] text-ink-muted">{m.titre}</p>
                  <div role="group" aria-label={`Créneaux du ${libelleJourLong(jour.iso)}, ${m.titre.toLowerCase()}`} className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
                    {m.creneaux.map((minutes) => {
                      const choisi = creneau?.jour === jour.iso && creneau.minutes === minutes;
                      return (
                        <button
                          key={minutes}
                          type="button"
                          aria-pressed={choisi}
                          onClick={() => onChoisir({ jour: jour.iso, minutes })}
                          className={cx(
                            "h-12 rounded-md border font-semibold tabular-nums transition-colors",
                            choisi ? "border-[color:var(--teinte)] bg-[color:var(--teinte)] text-white" : "border-line bg-raised text-ink hover:border-ink-muted",
                          )}
                        >
                          {heure(minutes)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

function Section({ titre, sousTitre, children }: { titre: string; sousTitre?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-display text-title-2 text-ink">
        {titre}
      </h2>
      {sousTitre && <p className="mt-1 text-small text-ink-muted">{sousTitre}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* ================================================================== */
/* Étape 3 : coordonnées                                               */
/* ================================================================== */

type Erreurs = Partial<Record<keyof Coordonnees, string>>;

export function erreursCoordonnees(c: Coordonnees): Erreurs {
  const e: Erreurs = {};
  if (!c.prenom.trim()) e.prenom = "Indiquez votre prénom.";
  if (!c.nom.trim()) e.nom = "Indiquez votre nom.";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim())) e.email = "Indiquez une adresse e-mail valide.";
  if (c.telephone.replace(/\D/g, "").length < 10) e.telephone = "Indiquez un numéro à 10 chiffres.";
  return e;
}

function FormulaireCoordonnees({
  page,
  coord,
  onChange,
  onValide,
  erreurServeur,
}: {
  page: PagePublique;
  coord: Coordonnees;
  onChange: (c: Coordonnees) => void;
  onValide: () => void;
  erreurServeur: boolean;
}) {
  const [tentee, setTentee] = useState(false);
  const erreurs = tentee ? erreursCoordonnees(coord) : {};
  const maj = (modif: Partial<Coordonnees>) => onChange({ ...coord, ...modif });

  function soumettre(event: FormEvent) {
    event.preventDefault();
    setTentee(true);
    if (Object.keys(erreursCoordonnees(coord)).length === 0) onValide();
  }

  return (
    <Section titre="Vos coordonnées" sousTitre={`Pour que ${page.nomAtelier} puisse vous joindre si besoin.`}>
      <form id="formulaire-coordonnees" noValidate onSubmit={soumettre} className="space-y-4 rounded-lg border border-line bg-raised p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Champ libelle="Prénom" autoComplete="given-name" value={coord.prenom} onChange={(v) => maj({ prenom: v })} erreur={erreurs.prenom} maxLength={60} />
          <Champ libelle="Nom" autoComplete="family-name" value={coord.nom} onChange={(v) => maj({ nom: v })} erreur={erreurs.nom} maxLength={60} />
        </div>
        <Champ libelle="E-mail" type="email" autoComplete="email" inputMode="email" value={coord.email} onChange={(v) => maj({ email: v })} erreur={erreurs.email} placeholder="vous@exemple.fr" maxLength={254} />
        <Champ libelle="Téléphone" type="tel" autoComplete="tel" inputMode="tel" value={coord.telephone} onChange={(v) => maj({ telephone: v })} erreur={erreurs.telephone} placeholder="06 12 34 56 78" maxLength={30} />
        <Champ libelle="Un mot pour le professionnel" facultatif multiligne value={coord.note} onChange={(v) => maj({ note: v })} placeholder="Forme amande, couleur nude, ongles cassés…" maxLength={500} />
        {erreurServeur && (
          <p role="alert" className="text-small text-alerte">
            Vérifiez vos coordonnées.
          </p>
        )}
        <p className="text-small text-ink-muted">En confirmant, vous acceptez les conditions d'annulation : {conditionsAnnulation(page)}</p>
      </form>
    </Section>
  );
}

function Champ({
  libelle,
  value,
  onChange,
  erreur,
  facultatif,
  multiligne,
  ...attributs
}: {
  libelle: string;
  value: string;
  onChange: (v: string) => void;
  erreur?: string;
  facultatif?: boolean;
  multiligne?: boolean;
  type?: string;
  autoComplete?: string;
  inputMode?: "email" | "tel";
  placeholder?: string;
  maxLength?: number;
}) {
  const id = useId();
  const classe = cx(
    "w-full rounded-md border bg-raised px-3 text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-[color:var(--teinte)]",
    erreur ? "border-alerte" : "border-line",
    multiligne ? "min-h-[88px] py-2.5" : "h-12",
  );
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small font-semibold text-ink">
        {libelle}
        {facultatif && <span className="font-normal text-ink-muted"> (facultatif)</span>}
      </label>
      {multiligne ? (
        <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} className={classe} rows={3} {...attributs} />
      ) : (
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!erreur} aria-describedby={erreur ? `${id}-erreur` : undefined} className={classe} {...attributs} />
      )}
      {erreur && (
        <p id={`${id}-erreur`} className="text-small text-alerte">
          {erreur}
        </p>
      )}
    </div>
  );
}

/* ================================================================== */
/* Récapitulatif                                                       */
/* ================================================================== */

function Recapitulatif({
  page,
  prestation,
  detail,
  creneau,
  personne = null,
  onModifier,
}: {
  page: PagePublique;
  prestation: PrestationPublique;
  detail: Detail;
  creneau: Creneau | null;
  /** Prénom choisi, ou « Peu importe » ; null : pas d'équipe à choisir. */
  personne?: string | null;
  onModifier?: (e: Etape) => void;
}) {
  const { durees } = usePresentation();
  const acompte =
    prestation.acompteType === "fixe"
      ? prestation.acompteValeur
      : prestation.acompteType === "pourcentage"
        ? Math.round((detail.prixCentimes * prestation.acompteValeur) / 100)
        : 0;
  return (
    <div className="rounded-lg border border-line bg-raised p-5">
      <p className="text-label uppercase tracking-[0.14em] text-ink-muted">Votre réservation</p>
      <p className="mt-1 font-semibold text-ink">{page.nomAtelier}</p>
      {lieu(page) && <p className="text-small text-ink-muted">{lieu(page)}</p>}

      <dl className="mt-4 space-y-3 border-t border-line pt-4 text-small">
        <LigneRecap titre="Prestation" onModifier={onModifier && (() => onModifier("prestation"))}>
          <span className="block text-body text-ink">{prestation.nom}</span>
          {detail.options.map((o) => (
            <span key={o.option.id} className="block text-ink-muted">
              + {o.option.nom}
              {o.option.unite === "ongle" ? ` (${o.quantite} ongle${o.quantite > 1 ? "s" : ""})` : ""} · {formatPrix(o.prixCentimes)}
            </span>
          ))}
        </LigneRecap>
        <LigneRecap titre="Date et heure" onModifier={onModifier && creneau ? () => onModifier("creneau") : undefined}>
          <span className={cx("block", creneau ? "text-body text-ink first-letter:uppercase" : "text-ink-muted")}>
            {creneau ? libelleCreneau(creneau) : "À choisir"}
          </span>
          {durees && <span className="block text-ink-muted">Durée : {formatDuree(detail.dureeMinutes)}</span>}
        </LigneRecap>
        {personne && (
          <LigneRecap titre="Avec">
            <span className="block text-body text-ink">{personne}</span>
          </LigneRecap>
        )}
      </dl>

      <div className="mt-4 flex items-start justify-between gap-3 border-t border-line pt-4">
        <div>
          <p className="font-semibold text-ink">Total</p>
          {prestation.promo && <BadgePromo className="mt-1" promo={prestation.promo} />}
        </div>
        <PrixPromo prixCentimes={detail.prixCentimes} promo={promoDe(prestation, detail)} className="text-title-2" />
      </div>
      <p className="mt-1 text-small text-ink-muted">À régler sur place.</p>
      {acompte > 0 && <p className="mt-2 text-small text-ink">Acompte de {formatPrix(acompte)} demandé : {page.nomAtelier} vous indiquera comment le régler.</p>}
      <p className="mt-3 text-small text-ink-muted">{conditionsAnnulation(page)}</p>
    </div>
  );
}

function LigneRecap({ titre, children, onModifier }: { titre: string; children: ReactNode; onModifier?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <dt className="text-ink-muted">{titre}</dt>
        <dd>{children}</dd>
      </div>
      {onModifier && (
        <button type="button" onClick={onModifier} className="flex-none text-small font-semibold text-[color:var(--teinte)] underline-offset-2 hover:underline">
          Modifier<span className="sr-only"> : {titre.toLowerCase()}</span>
        </button>
      )}
    </div>
  );
}

/** Sur téléphone : récapitulatif repliable au-dessus de l'étape. */
function RecapitulatifMobile({
  page,
  prestation,
  detail,
  creneau,
  personne = null,
  cacheLarge = true,
}: {
  page: PagePublique;
  prestation: PrestationPublique;
  detail: Detail;
  creneau: Creneau | null;
  personne?: string | null;
  /** Masqué sur écran large, où le récapitulatif est à côté. */
  cacheLarge?: boolean;
}) {
  const { durees } = usePresentation();
  return (
    <details className={cx("group mb-5 rounded-lg border border-line bg-raised", cacheLarge && "lg:hidden")}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:hidden">
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink">{prestation.nom}</span>
          <span className="block truncate text-small text-ink-muted first-letter:uppercase">
            {creneau ? libelleCreneau(creneau) : durees ? formatDuree(detail.dureeMinutes) : "Date à choisir"}
          </span>
        </span>
        <span className="text-small font-semibold text-[color:var(--teinte)] group-open:hidden">Détail</span>
        <span className="hidden text-small font-semibold text-[color:var(--teinte)] group-open:inline">Masquer</span>
      </summary>
      <div className="border-t border-line p-1">
        <div className="[&>div]:border-0">
          <Recapitulatif page={page} prestation={prestation} detail={detail} creneau={creneau} personne={personne} />
        </div>
      </div>
    </details>
  );
}

/* ================================================================== */
/* Confirmation                                                        */
/* ================================================================== */

function Confirmation({
  page,
  rdv,
  detail,
  avecEquipe = false,
  lienRetour,
  onRetour,
  onRecommencer,
}: {
  page: PagePublique;
  rdv: RendezVousConfirme;
  detail: Detail;
  /** Le salon a plusieurs personnes réservables : on dit qui recevra le client. */
  avecEquipe?: boolean;
  lienRetour?: string;
  onRetour?: () => void;
  onRecommencer?: () => void;
}) {
  const { messageConfirmation } = usePresentation();
  const debut = new Date(rdv.debut);
  const creneau: Creneau = { jour: `${debut.getFullYear()}-${String(debut.getMonth() + 1).padStart(2, "0")}-${String(debut.getDate()).padStart(2, "0")}`, minutes: debut.getHours() * 60 + debut.getMinutes() };
  const agenda = useMemo(() => {
    const contenu = fichierAgenda({
      id: rdv.id,
      titre: `${rdv.prestation} · ${page.nomAtelier}`,
      debut,
      fin: new Date(rdv.fin),
      lieu: lieu(page),
      description: `Rendez-vous réservé en ligne. ${conditionsAnnulation(page)}`,
    });
    // Lien « data: » : fonctionne partout (y compris dans un widget), rien à libérer ensuite.
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(contenu)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rdv.id]);

  return (
    <div className="mx-auto max-w-xl py-6 sm:py-10">
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-[color:var(--teinte)] text-white">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <h1 className="mt-5 font-display text-title-1 text-ink">Rendez-vous confirmé</h1>
      <p role="status" className="mt-2 text-body-lg text-ink">
        {page.nomAtelier} vous attend <span className="font-semibold">{libelleCreneau(creneau)}</span>
        {avecEquipe && rdv.collaborateur ? (
          <>
            , avec <span className="font-semibold">{rdv.collaborateur.prenom}</span>
          </>
        ) : null}
        .
      </p>

      <div className="mt-6 rounded-lg border border-line bg-raised p-5">
        <p className="font-semibold text-ink">{rdv.prestation}</p>
        {detail.options.map((o) => (
          <p key={o.option.id} className="text-small text-ink-muted">
            + {o.option.nom}
            {o.option.unite === "ongle" ? ` (${o.quantite} ongle${o.quantite > 1 ? "s" : ""})` : ""}
          </p>
        ))}
        <p className="mt-1 text-small text-ink-muted">{lieu(page)}</p>
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
          <span className="text-small text-ink-muted">
            Total, à régler sur place
            {rdv.promotionMotif ? ` (${rdv.promotionMotif})` : ""}
          </span>
          <PrixPromo
            prixCentimes={rdv.prixCentimes}
            promo={rdv.prixInitialCentimes !== null ? { prixInitialCentimes: rdv.prixInitialCentimes, motif: rdv.promotionMotif ?? "", type: "montant", valeur: 0, fin: null } : null}
          />
        </div>
      </div>

      {messageConfirmation.trim() && <p className="mt-4 whitespace-pre-line text-ink">{messageConfirmation.trim()}</p>}

      <p className="mt-4 text-small text-ink-muted">
        Un empêchement ? Prévenez {page.nomAtelier} au plus tôt{page.telephone ? ` (${page.telephone})` : ""}. {conditionsAnnulation(page)}
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <a href={agenda} download="rendez-vous.ics" className={boutonSecondaire + " no-underline"}>
          Ajouter à mon agenda
        </a>
        <LienRetour lienRetour={lienRetour} onRetour={onRetour} className="inline-flex h-11 items-center rounded-full px-4 font-semibold text-[color:var(--teinte)] no-underline hover:underline">
          Retour à la page de {page.nomAtelier}
        </LienRetour>
        {onRecommencer && (
          <button type="button" onClick={onRecommencer} className="inline-flex h-11 items-center rounded-full px-4 font-semibold text-[color:var(--teinte)] hover:underline">
            Prendre un autre rendez-vous
          </button>
        )}
      </div>
    </div>
  );
}
