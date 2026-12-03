import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  IconeChevronGauche,
  IconeCorbeille,
  IconeCrayon,
  IconePlus,
  boutonAlertePlein,
  boutonIcone,
  boutonIconeDiscret,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { ExceptionPanneau, PastilleType, resumerException } from "@/components/espace/ExceptionPanneau";
import {
  aujourdhuiIso,
  dateDepuisIso,
  decalerJour,
  horairesDuJour,
  jourIso,
  listExceptions,
  supprimerException,
  versHeure,
  type EtatJour,
  type ExceptionPlanning,
  type SemaineType,
  type TypeException,
} from "@/lib/exceptionsPlanningService";

const LIBELLES_TYPE: Record<TypeException, string> = {
  conges: "Congés",
  fermeture: "Fermeture exceptionnelle",
  ouverture: "Ouverture exceptionnelle",
};

const LIBELLES_ETAT: Record<EtatJour, string> = {
  ouvert: "ouvert",
  ferme: "fermé habituellement",
  conges: "congés",
  fermeture: "fermeture exceptionnelle",
  partiel: "fermé une partie de la journée",
  exceptionnel: "ouverture exceptionnelle",
};

/* Codes du calendrier : créneau libre = carte bordée, indisponible = nude (charte). */
const STYLES_ETAT: Record<EtatJour, string> = {
  ouvert: "border border-line bg-raised text-ink",
  partiel: "border border-line bg-raised text-ink",
  exceptionnel: "border border-sauge bg-raised text-ink",
  ferme: "bg-nude text-ink-muted",
  fermeture: "bg-nude text-ink-muted",
  conges: "bg-prune-soft text-prune",
};

const SURVOL_ETAT: Record<EtatJour, string> = {
  ouvert: "hover:bg-prune-soft",
  partiel: "hover:bg-prune-soft",
  exceptionnel: "hover:bg-prune-soft",
  ferme: "hover:bg-line",
  fermeture: "hover:bg-line",
  conges: "hover:bg-line",
};

const MARQUEURS: Partial<Record<EtatJour, string>> = {
  partiel: "bg-corail",
  fermeture: "bg-corail",
  exceptionnel: "bg-sauge",
};

const ENTETES = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const moisAnnee = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const jourComplet = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const moisCourt = new Intl.DateTimeFormat("fr-FR", { month: "short" });

type Edition =
  | { exception: ExceptionPlanning }
  | { exception: null; date?: string; type?: TypeException };

type Props = { proId: string; semaine: SemaineType };

export function CongesExceptions({ proId, semaine }: Props) {
  const aujourdhui = aujourdhuiIso();
  const depuis = decalerJour(aujourdhui, -90);
  const { data: exceptions = [], isLoading, error, refetch } = useQuery({
    queryKey: ["exceptions-planning", proId, depuis],
    queryFn: () => listExceptions(proId, depuis),
  });

  const [edition, setEdition] = useState<Edition | null>(null);
  const [voirPassees, setVoirPassees] = useState(false);

  const aVenir = exceptions.filter((e) => e.dateFin >= aujourdhui);
  const passees = exceptions.filter((e) => e.dateFin < aujourdhui).reverse();

  function choisirJour(iso: string) {
    const { etat, exceptions: duJour } = horairesDuJour(iso, semaine, exceptions);
    if (duJour.length > 0) setEdition({ exception: duJour[duJour.length - 1] });
    else setEdition({ exception: null, date: iso, type: etat === "ferme" ? "ouverture" : "fermeture" });
  }

  return (
    <section className="rounded-lg border border-line bg-raised p-4 sm:p-6" aria-labelledby="titre-conges">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="titre-conges" className="font-display text-title-2 text-ink">
            Congés et exceptions
          </h2>
          <p className="mt-1 text-small text-ink-muted">
            Touchez un jour du calendrier, ou ajoutez une période. Chaque modification est enregistrée aussitôt.
          </p>
        </div>
        <button type="button" className={boutonSecondaire} onClick={() => setEdition({ exception: null, type: "conges" })}>
          <IconePlus taille={18} />
          Ajouter
        </button>
      </div>

      {error ? (
        <p className="mt-5 text-small text-alerte" role="alert">
          Vos congés et exceptions n'ont pas pu être chargés.{" "}
          <button type="button" className="font-semibold underline" onClick={() => refetch()}>
            Réessayer
          </button>
        </p>
      ) : (
        <>
          <Calendrier semaine={semaine} exceptions={exceptions} chargement={isLoading} onChoisir={choisirJour} />

          <div className="mt-8">
            <h3 className="text-label text-ink-muted">À venir</h3>
            {isLoading ? (
              <div aria-hidden="true" className="mt-3 animate-pulse space-y-2">
                <div className="h-[72px] rounded-md bg-nude" />
                <div className="h-[72px] rounded-md bg-nude" />
              </div>
            ) : aVenir.length === 0 ? (
              <p className="mt-3 rounded-md border border-dashed border-line bg-surface px-4 py-6 text-center text-small text-ink-muted">
                Aucun congé ni exception prévu. Vos horaires habituels s'appliquent.
              </p>
            ) : (
              <ul className="mt-3 overflow-hidden rounded-lg border border-line">
                {aVenir.map((exception) => (
                  <LigneException
                    key={exception.id}
                    proId={proId}
                    exception={exception}
                    enCours={exception.dateDebut <= aujourdhui}
                    onModifier={() => setEdition({ exception })}
                  />
                ))}
              </ul>
            )}

            {passees.length > 0 && (
              <div className="mt-4">
                <button
                  type="button"
                  aria-expanded={voirPassees}
                  onClick={() => setVoirPassees((v) => !v)}
                  className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-small font-semibold text-prune hover:bg-prune-soft"
                >
                  <span className={cx("inline-flex transition-transform", voirPassees ? "rotate-90" : "-rotate-90")}>
                    <IconeChevronGauche taille={16} />
                  </span>
                  {voirPassees ? "Masquer" : "Afficher"} les exceptions passées ({passees.length})
                </button>
                {voirPassees && (
                  <ul className="mt-2 overflow-hidden rounded-lg border border-line opacity-80">
                    {passees.map((exception) => (
                      <LigneException key={exception.id} proId={proId} exception={exception} passee />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {edition && (
        <ExceptionPanneau
          key={edition.exception?.id ?? `nouvelle-${"date" in edition ? edition.date : ""}`}
          proId={proId}
          semaine={semaine}
          exception={edition.exception}
          dateInitiale={edition.exception === null ? edition.date : undefined}
          typeInitial={edition.exception === null ? edition.type : undefined}
          onFermer={() => setEdition(null)}
        />
      )}
    </section>
  );
}

/* ================================================================== */
/* Calendrier mensuel                                                  */
/* ================================================================== */

function Calendrier({
  semaine,
  exceptions,
  chargement,
  onChoisir,
}: {
  semaine: SemaineType;
  exceptions: ExceptionPlanning[];
  chargement: boolean;
  onChoisir: (iso: string) => void;
}) {
  const aujourdhui = aujourdhuiIso();
  const [decalage, setDecalage] = useState(0); // mois après le mois courant, de 0 à 12

  const mois = useMemo(() => {
    const courant = dateDepuisIso(aujourdhui);
    const premier = new Date(courant.getFullYear(), courant.getMonth() + decalage, 1);
    const vides = (premier.getDay() + 6) % 7; // lundi en premier
    const nb = new Date(premier.getFullYear(), premier.getMonth() + 1, 0).getDate();
    const jours = Array.from({ length: nb }, (_, i) => jourIso(new Date(premier.getFullYear(), premier.getMonth(), i + 1)));
    return { premier, vides, jours };
  }, [decalage, aujourdhui]);

  return (
    <div className="mt-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-ink first-letter:uppercase" aria-live="polite">
          {moisAnnee.format(mois.premier)}
        </h3>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Mois précédent"
            className={boutonIcone}
            disabled={decalage === 0}
            onClick={() => setDecalage((d) => d - 1)}
          >
            <IconeChevronGauche />
          </button>
          <button
            type="button"
            aria-label="Mois suivant"
            className={boutonIcone}
            disabled={decalage >= 12}
            onClick={() => setDecalage((d) => d + 1)}
          >
            <span className="inline-flex rotate-180">
              <IconeChevronGauche />
            </span>
          </button>
        </div>
      </div>

      <div className={cx("mt-3 grid grid-cols-7 gap-1 sm:gap-1.5", chargement && "animate-pulse")}>
        {ENTETES.map((entete) => (
          <div key={entete} aria-hidden="true" className="pb-1 text-center text-label text-ink-muted">
            {entete}
          </div>
        ))}
        {Array.from({ length: mois.vides }, (_, i) => (
          <div key={`vide-${i}`} aria-hidden="true" />
        ))}
        {mois.jours.map((iso) => {
          const { etat, plages } = horairesDuJour(iso, semaine, exceptions);
          const passe = iso < aujourdhui;
          const estAujourdhui = iso === aujourdhui;
          const marqueur = MARQUEURS[etat];
          const detailHeures =
            plages.length > 0 && etat !== "ouvert"
              ? `, ouvert ${plages.map((p) => `de ${versHeure(p.debut)} à ${versHeure(p.fin)}`).join(" et ")}`
              : "";
          return (
            <button
              key={iso}
              type="button"
              disabled={passe || chargement}
              onClick={() => onChoisir(iso)}
              aria-label={`${jourComplet.format(dateDepuisIso(iso))}${estAujourdhui ? ", aujourd'hui" : ""} : ${LIBELLES_ETAT[etat]}${detailHeures}`}
              className={cx(
                "relative flex h-11 flex-col items-center justify-center rounded-md text-small tabular-nums transition-colors sm:h-14",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-1",
                STYLES_ETAT[etat],
                passe ? "cursor-default opacity-40" : SURVOL_ETAT[etat],
                estAujourdhui && "ring-2 ring-prune",
              )}
            >
              <span className={cx("font-semibold", etat === "conges" && "text-prune")}>{Number(iso.slice(8))}</span>
              <span className={cx("mt-0.5 h-1.5 w-1.5 rounded-full", marqueur ?? "bg-transparent")} />
            </button>
          );
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-small text-ink-muted" aria-label="Légende">
        <Legende classe="border border-line bg-raised">Ouvert</Legende>
        <Legende classe="bg-nude">Fermé</Legende>
        <Legende classe="bg-prune-soft">Congés</Legende>
        <Legende classe="border border-line bg-raised" point="bg-corail">
          Fermeture exceptionnelle
        </Legende>
        <Legende classe="border border-sauge bg-raised" point="bg-sauge">
          Ouverture exceptionnelle
        </Legende>
      </ul>
    </div>
  );
}

function Legende({ classe, point, children }: { classe: string; point?: string; children: string }) {
  return (
    <li className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={cx("relative inline-flex h-4 w-4 items-end justify-center rounded-[4px] pb-0.5", classe)}>
        {point && <span className={cx("h-1 w-1 rounded-full", point)} />}
      </span>
      {children}
    </li>
  );
}

/* ================================================================== */
/* Ligne de la liste                                                   */
/* ================================================================== */

function LigneException({
  proId,
  exception,
  enCours,
  passee,
  onModifier,
}: {
  proId: string;
  exception: ExceptionPlanning;
  enCours?: boolean;
  passee?: boolean;
  onModifier?: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirmer, setConfirmer] = useState(false);
  const supprimer = useMutation({
    mutationFn: () => supprimerException(exception.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exceptions-planning", proId] });
      queryClient.invalidateQueries({ queryKey: ["agenda"] });
    },
  });

  const debut = dateDepuisIso(exception.dateDebut);
  const tuile: Record<TypeException, string> = {
    conges: "bg-prune-soft text-prune",
    fermeture: "bg-nude text-ink",
    ouverture: "border border-sauge bg-raised text-sauge",
  };

  if (confirmer) {
    return (
      <li role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-nude px-3 py-3 last:border-b-0 sm:px-4">
        <div className="min-w-0 flex-1">
          <p className="text-small text-ink">Supprimer cette exception ? Vos horaires habituels s'appliqueront de nouveau.</p>
          {supprimer.isError && <p className="mt-1 text-small text-alerte">La suppression n'a pas abouti.</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className={boutonSecondaire} onClick={() => setConfirmer(false)}>
            Garder
          </button>
          <button type="button" className={boutonAlertePlein} disabled={supprimer.isPending} onClick={() => supprimer.mutate()}>
            {supprimer.isPending ? "Suppression…" : "Supprimer"}
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 border-b border-line bg-raised px-3 py-3 last:border-b-0 sm:gap-4 sm:px-4">
      {/* Tuile date, comme les jours de la page de réservation. */}
      <div
        aria-hidden="true"
        className={cx("flex h-14 w-12 flex-none flex-col items-center justify-center rounded-md", tuile[exception.type])}
      >
        <span className="text-label">{moisCourt.format(debut)}</span>
        <span className="font-display text-title-2 leading-none tabular-nums">{debut.getDate()}</span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <PastilleType type={exception.type} />
          <p className="font-semibold text-ink">{LIBELLES_TYPE[exception.type]}</p>
          {exception.motif && <span className="text-small text-ink-muted">· {exception.motif}</span>}
          {enCours && <Badge ton="prune">En cours</Badge>}
        </div>
        <p className="mt-0.5 text-small text-ink-muted tabular-nums first-letter:uppercase">{resumerException(exception)}</p>
      </div>

      {!passee && (
        <div className="flex flex-none items-center gap-1">
          <button
            type="button"
            onClick={onModifier}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small font-semibold text-prune transition-colors hover:bg-prune-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
          >
            <IconeCrayon taille={16} />
            <span className="hidden sm:inline">Modifier</span>
            <span className="sr-only sm:hidden">Modifier</span>
          </button>
          <button
            type="button"
            aria-label="Supprimer cette exception"
            onClick={() => setConfirmer(true)}
            className={cx(boutonIconeDiscret, "hover:text-alerte")}
          >
            <IconeCorbeille taille={18} />
          </button>
        </div>
      )}
    </li>
  );
}
