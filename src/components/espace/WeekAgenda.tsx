import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, IconButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Pill";
import { ExceptionPanneau, PastilleType, resumerException } from "@/components/espace/ExceptionPanneau";
import { IconeAlerte, boutonIcone, boutonSecondaire } from "@/components/espace/EspaceUI";
import { cn } from "@/lib/cn";
import { ajouterJours, debutDeSemaine, heureEnMinutes, memeJour, minutesEnHeure } from "@/lib/format";
import {
  horairesDuJour,
  jourIso,
  listExceptions,
  versMinutes,
  type EtatJour,
  type ExceptionPlanning,
  type HorairesJour,
  type Plage,
  type SemaineType,
  type TypeException,
} from "@/lib/exceptionsPlanningService";
import { useHorairesSemaine } from "@/hooks/useHorairesSemaine";
import { getAgendaSemaine } from "@/lib/supabaseService";
import type { Pro, RendezVous } from "@/lib/types";

const PX_PAR_HEURE = 56;
const LARGEUR_HEURES = 56;

type Vue = "semaine" | "jour";
type Indisponibilite = { id: string; jour: number; debut: string; fin: string; motif?: string | null };
type Edition =
  | { exception: ExceptionPlanning }
  | { exception: null; date: string; type: TypeException; heures?: { debut: string; fin: string } };

const moisCourt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const moisLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

const LIBELLE_ETAT_COURT: Partial<Record<EtatJour, string>> = {
  conges: "Congés",
  fermeture: "Fermé",
  partiel: "Horaires réduits",
  exceptionnel: "Horaires spéciaux",
};
const TYPE_ETAT: Partial<Record<EtatJour, TypeException>> = {
  conges: "conges",
  fermeture: "fermeture",
  partiel: "fermeture",
  exceptionnel: "ouverture",
};

function titreSemaine(lundi: Date): string {
  const dimanche = ajouterJours(lundi, 6);
  if (lundi.getMonth() === dimanche.getMonth()) return `${lundi.getDate()} – ${moisLong.format(dimanche)}`;
  return `${moisCourt.format(lundi)} – ${moisCourt.format(dimanche)}`;
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

/** Heure courante, rafraîchie chaque minute (ligne « maintenant », indicateurs). */
function useMaintenant() {
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    const minuteur = window.setInterval(() => setMaintenant(new Date()), 60_000);
    return () => window.clearInterval(minuteur);
  }, []);
  return maintenant;
}

/** Premier créneau libre d'au moins 30 min à partir de `depuis`, dans les plages réellement ouvertes. */
function premierCreneauLibre(plages: Plage[], rdvs: RendezVous[], depuis: number): [number, number] | null {
  const tries = [...rdvs].sort((a, b) => a.debut.localeCompare(b.debut));
  for (const plage of plages) {
    let curseur = Math.max(plage.debut, Math.ceil(depuis / 15) * 15);
    for (const rdv of tries) {
      const d = heureEnMinutes(rdv.debut);
      const f = heureEnMinutes(rdv.fin);
      if (f <= curseur || d >= plage.fin) continue;
      if (d - curseur >= 30) return [curseur, d];
      curseur = Math.max(curseur, f);
    }
    if (plage.fin - curseur >= 30) return [curseur, plage.fin];
  }
  return null;
}

/** Périodes fermées dans la fenêtre affichée (complément des plages ouvertes). */
function periodesFermees(plages: Plage[], debut: number, fin: number): Plage[] {
  const resultat: Plage[] = [];
  let curseur = debut;
  for (const plage of [...plages].sort((a, b) => a.debut - b.debut)) {
    if (plage.debut > curseur) resultat.push({ debut: curseur, fin: Math.min(plage.debut, fin) });
    curseur = Math.max(curseur, plage.fin);
  }
  if (curseur < fin) resultat.push({ debut: curseur, fin });
  return resultat.filter((p) => p.fin > p.debut);
}

/** Répartit les rendez-vous qui se chevauchent côte à côte. */
function disposer(rdvs: RendezVous[]) {
  const position = new Map<string, { voie: number; voies: number }>();
  let groupe: Array<{ id: string; voie: number }> = [];
  let finsVoies: number[] = [];
  let finGroupe = -1;
  const clore = () => {
    groupe.forEach((g) => position.set(g.id, { voie: g.voie, voies: finsVoies.length }));
    groupe = [];
    finsVoies = [];
  };
  for (const rdv of [...rdvs].sort((a, b) => a.debut.localeCompare(b.debut))) {
    const d = heureEnMinutes(rdv.debut);
    const f = heureEnMinutes(rdv.fin);
    if (d >= finGroupe) clore();
    let voie = finsVoies.findIndex((fin) => fin <= d);
    if (voie === -1) {
      voie = finsVoies.length;
      finsVoies.push(f);
    } else finsVoies[voie] = f;
    groupe.push({ id: rdv.id, voie });
    finGroupe = Math.max(finGroupe, f);
  }
  clore();
  return position;
}

const dansLesHoraires = (rdv: RendezVous, plages: Plage[]) => {
  const d = heureEnMinutes(rdv.debut);
  const f = heureEnMinutes(rdv.fin);
  return plages.some((p) => d >= p.debut && f <= p.fin);
};

/* ================================================================== */

export function WeekAgenda({ pro }: { pro: Pro }) {
  const aujourdhui = useMemo(() => new Date(), []);
  const maintenant = useMaintenant();
  const [lundi, setLundi] = useState(() => debutDeSemaine(aujourdhui));
  // Mobile d'abord : vue Jour par défaut sur petit écran.
  const [vue, setVue] = useState<Vue>(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "jour" : "semaine",
  );
  const [jourVue, setJourVue] = useState(() => (aujourdhui.getDay() + 6) % 7);
  const [selectionId, setSelectionId] = useState<string | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const { data: agendaData, isLoading } = useQuery({
    queryKey: ["agenda", pro.id, lundi.toISOString()],
    queryFn: () => getAgendaSemaine(pro.id, lundi),
  });

  const lundiIso = jourIso(lundi);
  const { data: exceptions = [], isLoading: chargementExceptions } = useQuery({
    queryKey: ["exceptions-planning", pro.id, "agenda", lundiIso],
    queryFn: () => listExceptions(pro.id, lundiIso),
  });

  const rendezVous = useMemo(() => agendaData?.rendezVous ?? [], [agendaData?.rendezVous]);
  const indisponibilites = useMemo<Indisponibilite[]>(
    () => agendaData?.indisponibilites ?? [],
    [agendaData?.indisponibilites],
  );

  // Horaires jour par jour (pause comprise) ; les anciennes colonnes de la pro servent d'aperçu pendant le chargement.
  const semaine: SemaineType = useHorairesSemaine(pro).semaine!;

  const jours = useMemo(() => Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i)), [lundi]);
  const isoJours = useMemo(() => jours.map(jourIso), [jours]);
  const horaires = useMemo(
    () => isoJours.map((iso) => horairesDuJour(iso, semaine, exceptions)),
    [isoJours, semaine, exceptions],
  );

  const rdvParJour = useMemo(() => jours.map((_, i) => rendezVous.filter((r) => r.jour === i)), [jours, rendezVous]);
  const indispoParJour = useMemo(
    () => jours.map((_, i) => indisponibilites.filter((r) => r.jour === i)),
    [jours, indisponibilites],
  );

  // Fenêtre horaire commune à la semaine : horaires habituels, ouvertures exceptionnelles et rendez-vous hors horaires.
  const { debutGrille, finGrille } = useMemo(() => {
    let min = pro.heureOuverture * 60;
    let max = pro.heureFermeture * 60;
    horaires.forEach((h) => h.plages.forEach((p) => ((min = Math.min(min, p.debut)), (max = Math.max(max, p.fin)))));
    [...rendezVous, ...indisponibilites].forEach((r) => {
      min = Math.min(min, heureEnMinutes(r.debut));
      max = Math.max(max, heureEnMinutes(r.fin));
    });
    return { debutGrille: Math.max(0, Math.floor(min / 60) * 60), finGrille: Math.min(24 * 60, Math.ceil(max / 60) * 60) };
  }, [pro.heureOuverture, pro.heureFermeture, horaires, rendezVous, indisponibilites]);

  const colonnes = vue === "semaine" ? [0, 1, 2, 3, 4, 5, 6] : [jourVue];
  const selection = rendezVous.find((r) => r.id === selectionId) ?? null;
  const indexAujourdhui = jours.findIndex((d) => memeJour(d, aujourdhui));
  const minutesMaintenant = maintenant.getHours() * 60 + maintenant.getMinutes();

  const exceptionsSemaine = exceptions.filter((e) => e.dateFin >= isoJours[0] && e.dateDebut <= isoJours[6]);

  useEffect(() => {
    if (selectionId && window.innerWidth < 1024) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectionId]);

  /* ---------- Navigation ---------- */
  function naviguer(sens: 1 | -1) {
    setSelectionId(null);
    if (vue === "semaine") {
      setLundi((l) => ajouterJours(l, 7 * sens));
      return;
    }
    const nouveau = jourVue + sens;
    if (nouveau < 0) {
      setLundi((l) => ajouterJours(l, -7));
      setJourVue(6);
    } else if (nouveau > 6) {
      setLundi((l) => ajouterJours(l, 7));
      setJourVue(0);
    } else setJourVue(nouveau);
  }

  function allerAujourdhui() {
    setSelectionId(null);
    setLundi(debutDeSemaine(aujourdhui));
    setJourVue((aujourdhui.getDay() + 6) % 7);
  }

  function ouvrirJour(index: number) {
    setJourVue(index);
    setVue("jour");
  }

  function bloquerUnCreneau() {
    const index = vue === "jour" ? jourVue : indexAujourdhui >= 0 ? indexAujourdhui : 0;
    const surAujourdhuiCible = index === indexAujourdhui;
    const ouvertureDuJour = horaires[index].plages[0]?.debut ?? pro.heureOuverture * 60;
    const debut = surAujourdhuiCible
      ? Math.max(ouvertureDuJour, Math.ceil(minutesMaintenant / 60) * 60)
      : ouvertureDuJour;
    const debutBorne = Math.min(debut, 22 * 60);
    setEdition({
      exception: null,
      date: isoJours[index],
      type: "fermeture",
      heures: { debut: minutesEnHeure(debutBorne), fin: minutesEnHeure(debutBorne + 60) },
    });
  }

  const surPeriodeCourante =
    vue === "semaine" ? memeJour(lundi, debutDeSemaine(aujourdhui)) : memeJour(jours[jourVue], aujourdhui);
  const titre = vue === "semaine" ? titreSemaine(lundi) : majuscule(jourLong.format(jours[jourVue]));
  const chargement = isLoading || chargementExceptions;

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6">
      {/* ---------- Barre de période ---------- */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" aria-label={vue === "semaine" ? "Semaine précédente" : "Jour précédent"} className={boutonIcone} onClick={() => naviguer(-1)}>
            <Icon name="chevronLeft" size={18} />
          </button>
          <button type="button" aria-label={vue === "semaine" ? "Semaine suivante" : "Jour suivant"} className={boutonIcone} onClick={() => naviguer(1)}>
            <Icon name="chevronRight" size={18} />
          </button>
          <div className="ml-2 min-w-0">
            <p className="text-label text-ink-muted">Agenda</p>
            <h1 className="truncate font-display text-title-1 text-ink" aria-live="polite">
              {titre}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!surPeriodeCourante && (
            <button type="button" className={cn(boutonSecondaire, "rounded-full")} onClick={allerAujourdhui}>
              Aujourd'hui
            </button>
          )}
          <div role="group" aria-label="Affichage" className="flex rounded-full bg-nude p-1">
            {(["jour", "semaine"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={vue === v}
                onClick={() => setVue(v)}
                className={cn(
                  "h-9 rounded-full px-4 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  vue === v ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
                )}
              >
                {v === "jour" ? "Jour" : "Semaine"}
              </button>
            ))}
          </div>
          <button type="button" className={boutonSecondaire} onClick={bloquerUnCreneau}>
            Bloquer un créneau
          </button>
        </div>
      </header>

      {/* ---------- Indicateurs ---------- */}
      <Indicateurs
        chargement={chargement}
        indexAujourdhui={indexAujourdhui}
        horairesAujourdhui={indexAujourdhui >= 0 ? horaires[indexAujourdhui] : null}
        rdvAujourdhui={indexAujourdhui >= 0 ? rdvParJour[indexAujourdhui] : []}
        minutesMaintenant={minutesMaintenant}
        rendezVous={rendezVous}
        horaires={horaires}
      />

      {/* ---------- Bandeau des jours (vue Jour) ---------- */}
      {vue === "jour" && (
        <div className="mt-5 grid grid-cols-7 gap-1.5" role="group" aria-label="Choisir un jour">
          {jours.map((d, i) => {
            const actif = i === jourVue;
            const ferme = horaires[i].plages.length === 0;
            const ajd = i === indexAujourdhui;
            return (
              <button
                key={i}
                type="button"
                aria-pressed={actif}
                onClick={() => setJourVue(i)}
                className={cn(
                  "relative flex h-14 flex-col items-center justify-center rounded-md transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-1",
                  actif
                    ? "bg-prune text-on-prune"
                    : ferme
                      ? "bg-nude text-ink-muted"
                      : "border border-line bg-raised text-ink hover:bg-prune-soft",
                )}
              >
                <span className="text-[12px] leading-4">{jourCourt.format(d)}</span>
                <span className={cn("font-semibold tabular-nums", ferme && !actif && "line-through")}>{d.getDate()}</span>
                {rdvParJour[i].length > 0 && (
                  <span className={cn("absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full", actif ? "bg-on-prune" : "bg-prune")} />
                )}
                {ajd && !actif && <span className="sr-only">, aujourd'hui</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-5 flex flex-col gap-6 lg:flex-row">
        {/* ---------- Grille ---------- */}
        <div className="min-w-0 flex-1">
          <div className={cn("overflow-x-auto rounded-lg border border-line bg-raised", chargement && "animate-pulse")}>
            <div style={{ minWidth: vue === "semaine" ? 860 : undefined }}>
              <div
                className="grid border-b border-line"
                style={{ gridTemplateColumns: `${LARGEUR_HEURES}px repeat(${colonnes.length}, minmax(0, 1fr))` }}
              >
                <div />
                {colonnes.map((j) => (
                  <EnteteJour
                    key={j}
                    date={jours[j]}
                    horaires={horaires[j]}
                    aujourdhui={j === indexAujourdhui}
                    cliquable={vue === "semaine"}
                    onClick={() => ouvrirJour(j)}
                  />
                ))}
              </div>

              <div
                className="grid"
                style={{ gridTemplateColumns: `${LARGEUR_HEURES}px repeat(${colonnes.length}, minmax(0, 1fr))` }}
              >
                <ColonneHeures debut={debutGrille} fin={finGrille} />
                {colonnes.map((j) => (
                  <ColonneJour
                    key={j}
                    horaires={horaires[j]}
                    rdvs={rdvParJour[j]}
                    indisponibilites={indispoParJour[j]}
                    debutGrille={debutGrille}
                    finGrille={finGrille}
                    minutesMaintenant={j === indexAujourdhui ? minutesMaintenant : null}
                    selectionId={selectionId}
                    vueJour={vue === "jour"}
                    onRendezVous={setSelectionId}
                    onException={(exception) => setEdition({ exception })}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ---------- Panneau latéral ---------- */}
        <div ref={detailRef} className="lg:w-80 lg:flex-none">
          <div className="lg:sticky lg:top-6">
            {selection ? (
              <DetailRendezVous
                rdv={selection}
                date={jours[selection.jour]}
                horsHoraires={!dansLesHoraires(selection, horaires[selection.jour].plages)}
                onFermer={() => setSelectionId(null)}
              />
            ) : (
              <ResumeSemaine
                rendezVous={rendezVous}
                exceptions={exceptionsSemaine}
                chargement={chargement}
                onException={(exception) => setEdition({ exception })}
              />
            )}
          </div>
        </div>
      </div>

      {edition && (
        <ExceptionPanneau
          key={edition.exception ? edition.exception.id : `nouvelle-${edition.date}`}
          proId={pro.id}
          semaine={semaine}
          exception={edition.exception}
          dateInitiale={edition.exception === null ? edition.date : undefined}
          typeInitial={edition.exception === null ? edition.type : undefined}
          heuresInitiales={edition.exception === null ? edition.heures : undefined}
          onFermer={() => setEdition(null)}
        />
      )}
    </main>
  );
}

/* ================================================================== */
/* Indicateurs (maquette : Aujourd'hui · Prochain · Créneau libre)     */
/* ================================================================== */

function Indicateurs({
  chargement,
  indexAujourdhui,
  horairesAujourdhui,
  rdvAujourdhui,
  minutesMaintenant,
  rendezVous,
  horaires,
}: {
  chargement: boolean;
  indexAujourdhui: number;
  horairesAujourdhui: HorairesJour | null;
  rdvAujourdhui: RendezVous[];
  minutesMaintenant: number;
  rendezVous: RendezVous[];
  horaires: HorairesJour[];
}) {
  let cartes: Array<{ libelle: string; valeur: string; ton?: "sauge" | "muted" }>;

  if (indexAujourdhui >= 0 && horairesAujourdhui) {
    const tries = [...rdvAujourdhui].sort((a, b) => a.debut.localeCompare(b.debut));
    const prochain = tries.find((r) => heureEnMinutes(r.debut) > minutesMaintenant);
    const libre = premierCreneauLibre(horairesAujourdhui.plages, tries, minutesMaintenant);
    const ferme = horairesAujourdhui.plages.length === 0;
    cartes = [
      {
        libelle: "Aujourd'hui",
        valeur:
          horairesAujourdhui.etat === "conges"
            ? "En congés"
            : tries.length === 0
              ? ferme
                ? "Fermé"
                : "Aucun rendez-vous"
              : `${tries.length} rendez-vous`,
        ton: tries.length === 0 ? "muted" : undefined,
      },
      {
        libelle: "Prochain",
        valeur: prochain ? `${prochain.debut} · ${prochain.prestation}` : "Plus de rendez-vous aujourd'hui",
        ton: prochain ? undefined : "muted",
      },
      {
        libelle: "Créneau libre",
        valeur: libre ? `${minutesEnHeure(libre[0])} – ${minutesEnHeure(libre[1])}` : ferme ? "Fermé aujourd'hui" : "Complet",
        ton: libre ? "sauge" : "muted",
      },
    ];
  } else {
    const enLigne = rendezVous.filter((r) => r.enLigne).length;
    const joursFermes = horaires.filter((h) => h.plages.length === 0).length;
    cartes = [
      { libelle: "Cette semaine", valeur: `${rendezVous.length} rendez-vous`, ton: rendezVous.length ? undefined : "muted" },
      { libelle: "Réservés en ligne", valeur: String(enLigne), ton: enLigne ? undefined : "muted" },
      { libelle: "Jours fermés", valeur: String(joursFermes), ton: "muted" },
    ];
  }

  return (
    <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
      {cartes.map((carte) => (
        <div key={carte.libelle} className="min-w-0 rounded-md border border-line bg-raised p-3 sm:p-4">
          <p className="truncate text-label text-ink-muted">{carte.libelle}</p>
          {chargement ? (
            <div aria-hidden="true" className="mt-1.5 h-5 w-24 max-w-full animate-pulse rounded-sm bg-nude" />
          ) : (
            <p
              className={cn(
                "mt-1 truncate text-small font-semibold tabular-nums sm:text-body",
                carte.ton === "sauge" ? "text-sauge" : carte.ton === "muted" ? "text-ink-muted" : "text-ink",
              )}
              title={carte.valeur}
            >
              {carte.valeur}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/* ================================================================== */
/* Grille                                                              */
/* ================================================================== */

function EnteteJour({
  date,
  horaires,
  aujourdhui,
  cliquable,
  onClick,
}: {
  date: Date;
  horaires: HorairesJour;
  aujourdhui: boolean;
  cliquable: boolean;
  onClick: () => void;
}) {
  const ferme = horaires.plages.length === 0;
  const special = LIBELLE_ETAT_COURT[horaires.etat];
  const type = TYPE_ETAT[horaires.etat];
  const contenu = (
    <>
      <span className={cn("text-[12px] leading-4", aujourdhui ? "font-semibold text-prune" : "text-ink-muted")}>
        {jourCourt.format(date)}
        {aujourdhui && " · aujourd'hui"}
      </span>
      <span className={cn("font-semibold tabular-nums", aujourdhui ? "text-prune" : ferme ? "text-ink-muted" : "text-ink")}>
        {date.getDate()}
      </span>
      {special && type && (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] leading-4 text-ink-muted">
          <PastilleType type={type} />
          {special}
        </span>
      )}
    </>
  );
  const classes = cn(
    "flex min-h-[64px] flex-col items-center justify-center border-l border-line px-2 py-2 text-center",
    aujourdhui && "bg-prune-soft",
  );
  return cliquable ? (
    <button
      type="button"
      onClick={onClick}
      title="Afficher ce jour"
      className={cn(classes, "transition-colors hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-prune")}
    >
      {contenu}
    </button>
  ) : (
    <div className={classes}>{contenu}</div>
  );
}

function ColonneHeures({ debut, fin }: { debut: number; fin: number }) {
  const heures = Array.from({ length: (fin - debut) / 60 }, (_, i) => debut / 60 + i);
  return (
    <div className="relative text-[12px] leading-4 text-ink-muted tabular-nums" style={{ height: ((fin - debut) / 60) * PX_PAR_HEURE }}>
      {heures.map((h, i) => (
        <span key={h} className="absolute right-2" style={{ top: i === 0 ? 4 : i * PX_PAR_HEURE - 8 }}>
          {String(h).padStart(2, "0")}:00
        </span>
      ))}
    </div>
  );
}

type ColonneJourProps = {
  horaires: HorairesJour;
  rdvs: RendezVous[];
  indisponibilites: Indisponibilite[];
  debutGrille: number;
  finGrille: number;
  minutesMaintenant: number | null;
  selectionId: string | null;
  vueJour: boolean;
  onRendezVous: (id: string) => void;
  onException: (exception: ExceptionPlanning) => void;
};

function ColonneJour({
  horaires,
  rdvs,
  indisponibilites,
  debutGrille,
  finGrille,
  minutesMaintenant,
  selectionId,
  vueJour,
  onRendezVous,
  onException,
}: ColonneJourProps) {
  const hauteur = ((finGrille - debutGrille) / 60) * PX_PAR_HEURE;
  const y = (minutes: number) => ((minutes - debutGrille) / 60) * PX_PAR_HEURE;
  const nbHeures = (finGrille - debutGrille) / 60;
  const journeeFermee = horaires.plages.length === 0;
  const fermees = journeeFermee ? [] : periodesFermees(horaires.plages, debutGrille, finGrille);
  const disposition = disposer(rdvs);

  const fermeturesHoraires = horaires.exceptions.filter((e) => e.type === "fermeture" && e.heureDebut && e.heureFin);
  const ouverture = horaires.etat === "exceptionnel" ? horaires.exceptions.find((e) => e.type === "ouverture") : undefined;
  const exceptionJournee = horaires.exceptions.find(
    (e) => e.type === "conges" || (e.type === "fermeture" && !e.heureDebut),
  );

  return (
    <div className={cn("relative border-l border-line", journeeFermee ? "bg-nude" : "bg-raised")} style={{ height: hauteur }}>
      {/* Lignes des heures */}
      {Array.from({ length: nbHeures - 1 }, (_, i) => (
        <div key={i} aria-hidden="true" className="absolute inset-x-0 border-t border-nude" style={{ top: (i + 1) * PX_PAR_HEURE }} />
      ))}

      {/* Heures fermées dans une journée ouverte (avant l'ouverture, après la fermeture, pause) */}
      {fermees.map((p) => (
        <div key={`${p.debut}`} aria-hidden="true" className="absolute inset-x-0 bg-nude" style={{ top: y(p.debut), height: y(p.fin) - y(p.debut) }} />
      ))}

      {/* Journée entièrement fermée : habituellement, congés ou fermeture exceptionnelle */}
      {journeeFermee && (
        <div className="absolute inset-x-1 top-4 flex justify-center">
          {exceptionJournee ? (
            <button
              type="button"
              onClick={() => onException(exceptionJournee)}
              className={cn(
                "flex max-w-full flex-col items-center gap-0.5 rounded-md px-3 py-2 text-center text-[12px] leading-4 transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                exceptionJournee.type === "conges"
                  ? "bg-prune-soft text-prune hover:bg-raised"
                  : "border border-dashed border-ink-muted bg-raised text-ink-muted hover:bg-surface",
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <PastilleType type={exceptionJournee.type} />
                {exceptionJournee.type === "conges" ? "Congés" : "Fermeture exceptionnelle"}
              </span>
              {exceptionJournee.motif && <span className="truncate">{exceptionJournee.motif}</span>}
            </button>
          ) : (
            <span className="text-small text-ink-muted">Fermé</span>
          )}
        </div>
      )}

      {/* Ouverture exceptionnelle : repère sauge sur la plage ouverte */}
      {ouverture &&
        horaires.plages.map((p) => (
          <div key={`ouv-${p.debut}`} aria-hidden="true" className="absolute left-0 w-[3px] bg-sauge" style={{ top: y(p.debut), height: y(p.fin) - y(p.debut) }} />
        ))}
      {ouverture && horaires.plages[0] && (
        <button
          type="button"
          onClick={() => onException(ouverture)}
          className="absolute right-1 z-10 inline-flex items-center gap-1 rounded-full border border-sauge bg-raised px-2 py-0.5 text-[11px] font-semibold leading-4 text-sauge hover:bg-surface"
          style={{ top: y(horaires.plages[0].debut) + 4 }}
        >
          {vueJour ? "Ouverture exceptionnelle" : "Exceptionnel"}
        </button>
      )}

      {/* Fermetures sur certaines heures (maquette : bloc « Indisponible » en pointillés) */}
      {fermeturesHoraires.map((e) => {
        const debut = Math.max(versMinutes(e.heureDebut!), debutGrille);
        const fin = Math.min(versMinutes(e.heureFin!), finGrille);
        if (fin <= debut) return null;
        return (
          <button
            key={e.id}
            type="button"
            onClick={() => onException(e)}
            aria-label={`Indisponible de ${e.heureDebut} à ${e.heureFin}${e.motif ? `, ${e.motif}` : ""}. Modifier.`}
            className="absolute inset-x-1 overflow-hidden rounded-sm border border-dashed border-ink-muted bg-nude px-2 py-1.5 text-left text-[12px] leading-4 text-ink-muted transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
            style={{ top: y(debut), height: Math.max(y(fin) - y(debut), 22) }}
          >
            <span className="block font-semibold">Indisponible</span>
            {e.motif && <span className="block truncate">{e.motif}</span>}
          </button>
        );
      })}

      {/* Indisponibilités déjà renvoyées par getAgendaSemaine */}
      {indisponibilites.map((ind) => {
        const top = y(heureEnMinutes(ind.debut));
        const h = Math.max(y(heureEnMinutes(ind.fin)) - top, 22);
        return (
          <div
            key={ind.id}
            className="absolute inset-x-1 overflow-hidden rounded-sm border border-dashed border-ink-muted bg-nude px-2 py-1.5 text-[12px] leading-4 text-ink-muted"
            style={{ top, height: h }}
          >
            <span className="block font-semibold">Indisponible</span>
            {ind.motif && <span className="block truncate">{ind.motif}</span>}
          </div>
        );
      })}

      {/* Rendez-vous */}
      {rdvs.map((rdv) => {
        const top = y(heureEnMinutes(rdv.debut));
        const h = Math.max(y(heureEnMinutes(rdv.fin)) - top, 24);
        const place = disposition.get(rdv.id) ?? { voie: 0, voies: 1 };
        return (
          <BlocRendezVous
            key={rdv.id}
            rdv={rdv}
            top={top}
            hauteur={h}
            gauche={`calc(${(place.voie / place.voies) * 100}% + 4px)`}
            largeur={`calc(${100 / place.voies}% - 8px)`}
            actif={selectionId === rdv.id}
            horsHoraires={!dansLesHoraires(rdv, horaires.plages)}
            onClick={() => onRendezVous(rdv.id)}
          />
        );
      })}

      {/* Maintenant */}
      {minutesMaintenant !== null && minutesMaintenant >= debutGrille && minutesMaintenant <= finGrille && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-20" style={{ top: y(minutesMaintenant) }}>
          <div className="h-0.5 bg-prune" />
          <div className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-prune" />
        </div>
      )}
    </div>
  );
}

function BlocRendezVous({
  rdv,
  top,
  hauteur,
  gauche,
  largeur,
  actif,
  horsHoraires,
  onClick,
}: {
  rdv: RendezVous;
  top: number;
  hauteur: number;
  gauche: string;
  largeur: string;
  actif: boolean;
  horsHoraires: boolean;
  onClick: () => void;
}) {
  const court = hauteur < 56;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      aria-label={`${rdv.debut} – ${rdv.fin}, ${rdv.cliente}, ${rdv.prestation}${rdv.enLigne ? ", réservé en ligne" : ""}${horsHoraires ? ", en dehors de vos horaires d'ouverture" : ""}`}
      className={cn(
        "absolute z-10 overflow-hidden rounded-sm px-2 py-1.5 text-left text-[12px] leading-4 transition-shadow",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
        rdv.enLigne ? "bg-prune text-on-prune" : "bg-prune-soft text-ink",
        horsHoraires && "ring-2 ring-alerte",
        actif && "shadow-card ring-2 ring-ink",
      )}
      style={{ top, height: hauteur, left: gauche, width: largeur }}
    >
      <span className={cn("flex items-center gap-1 font-semibold", court && "truncate")}>
        {horsHoraires && (
          <span className={cn("flex-none", rdv.enLigne ? "text-on-prune" : "text-alerte")}>
            <IconeAlerte taille={12} />
          </span>
        )}
        <span className="truncate">
          {rdv.cliente}
          {court && ` · ${rdv.prestation}`}
        </span>
      </span>
      {!court && <span className="block truncate">{rdv.prestation}</span>}
      {!court && hauteur >= 80 && (
        <span className="block tabular-nums opacity-90">{rdv.enLigne ? "Réservé en ligne" : `${rdv.debut} – ${rdv.fin}`}</span>
      )}
    </button>
  );
}

/* ================================================================== */
/* Panneau latéral                                                     */
/* ================================================================== */

function ResumeSemaine({
  rendezVous,
  exceptions,
  chargement,
  onException,
}: {
  rendezVous: RendezVous[];
  exceptions: ExceptionPlanning[];
  chargement: boolean;
  onException: (exception: ExceptionPlanning) => void;
}) {
  const enLigne = rendezVous.filter((r) => r.enLigne).length;
  return (
    <aside aria-label="Résumé de la semaine" className="rounded-lg border border-line bg-raised p-5">
      <h2 className="font-display text-title-2 text-ink">Cette semaine</h2>
      {chargement ? (
        <div aria-hidden="true" className="mt-4 animate-pulse space-y-2">
          <div className="h-5 w-40 rounded-sm bg-nude" />
          <div className="h-5 w-32 rounded-sm bg-nude" />
        </div>
      ) : rendezVous.length === 0 ? (
        <p className="mt-2 text-small text-ink-muted">
          Aucun rendez-vous cette semaine. Partagez votre page pour remplir vos créneaux.
        </p>
      ) : (
        <dl className="mt-3 space-y-2 text-small">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Rendez-vous</dt>
            <dd className="font-semibold tabular-nums">{rendezVous.length}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Réservés en ligne</dt>
            <dd className="font-semibold tabular-nums">{enLigne}</dd>
          </div>
        </dl>
      )}

      <h3 className="mt-6 text-label text-ink-muted">Congés et exceptions</h3>
      {exceptions.length === 0 ? (
        <p className="mt-2 text-small text-ink-muted">Vos horaires habituels s'appliquent toute la semaine.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {exceptions.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => onException(e)}
                className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
              >
                <span className="mt-1.5">
                  <PastilleType type={e.type} />
                </span>
                <span className="min-w-0 text-small">
                  <span className="block text-ink first-letter:uppercase">{resumerException(e)}</span>
                  {e.motif && <span className="block text-ink-muted">{e.motif}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-small text-ink-muted">
        Sélectionnez un rendez-vous pour voir son détail, ou un bloc grisé pour modifier une exception.
      </p>
    </aside>
  );
}

function DetailRendezVous({
  rdv,
  date,
  horsHoraires,
  onFermer,
}: {
  rdv: RendezVous;
  date: Date;
  horsHoraires: boolean;
  onFermer: () => void;
}) {
  return (
    <aside aria-label="Détail du rendez-vous" className="rounded-lg border border-line bg-raised p-5 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-label text-ink-muted first-letter:uppercase">{jourLong.format(date)}</p>
          <h2 className="mt-1 font-display text-title-2 text-ink">{rdv.cliente}</h2>
        </div>
        <IconButton label="Fermer le détail" onClick={onFermer} className="border-transparent">
          <Icon name="x" size={18} />
        </IconButton>
      </div>

      {rdv.enLigne && (
        <div className="mt-3">
          <Badge tone="prune">Réservé en ligne</Badge>
        </div>
      )}

      <dl className="mt-4 flex flex-col gap-2 text-small">
        <div className="flex justify-between gap-4">
          <dt className="text-ink-muted">Prestation</dt>
          <dd className="text-right font-semibold">{rdv.prestation}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-ink-muted">Horaire</dt>
          <dd className="font-semibold tabular-nums">
            {rdv.debut} – {rdv.fin}
          </dd>
        </div>
        {rdv.telephone && (
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Téléphone</dt>
            <dd>
              <a href={`tel:${rdv.telephone.replace(/[^\d+]/g, "")}`} className="font-semibold text-prune tabular-nums">
                {rdv.telephone}
              </a>
            </dd>
          </div>
        )}
        {rdv.note && (
          <div className="flex flex-col gap-1 rounded-md bg-nude px-3 py-2">
            <dt className="text-label text-ink-muted">Mot de le client</dt>
            <dd className="text-ink">{rdv.note}</dd>
          </div>
        )}
      </dl>

      {horsHoraires && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-alerte px-3 py-2 text-small text-ink">
          <span className="mt-px flex-none text-alerte">
            <IconeAlerte taille={16} />
          </span>
          Ce rendez-vous tombe en dehors de vos horaires d'ouverture ou pendant une fermeture. Pensez à prévenir le client.
        </p>
      )}

      <div className="mt-5 flex flex-col gap-2">
        <Button variant="secondary" className="w-full">
          Voir la fiche client
        </Button>
        <Button variant="secondary" className="w-full">
          Déplacer
        </Button>
        <Button variant="danger" className="w-full">
          Annuler le rendez-vous
        </Button>
      </div>
    </aside>
  );
}
