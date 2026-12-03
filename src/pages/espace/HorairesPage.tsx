import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { CongesExceptions } from "@/components/espace/CongesExceptions";
import {
  Badge,
  EtatCarte,
  Icone,
  IconeChevronBas,
  IconeCoche,
  IconePlus,
  PageHeader,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Interrupteur } from "@/components/espace/Formulaire";
import { PageLoader } from "@/components/ui/PageLoader";
import { useAuth } from "@/hooks/useAuth";
import { cleHorairesSemaine, useHorairesSemaine } from "@/hooks/useHorairesSemaine";
import { useTitle } from "@/hooks/useTitle";
import { formatDuree } from "@/lib/affichage";
import { versHeure, type Plage } from "@/lib/exceptionsPlanningService";
import {
  HEURES_POSSIBLES,
  HEURE_MAX,
  HEURE_MIN,
  JOURS_SEMAINE,
  PAS_MINUTES,
  RACCOURCIS_JOURS,
  ajouterPause,
  dureeJour,
  dureeSemaine,
  erreurJour,
  horairesIdentiques,
  memesHoraires,
  nomJour,
  resumerSemaine,
  retirerPause,
  versSemaineType,
  type HorairesSemaine,
} from "@/lib/horairesSemaine";
import { enregistrerHorairesSemaine } from "@/lib/horairesService";
import { getOrCreateMyPro } from "@/lib/supabaseService";

type Mode = "identiques" | "differents";

/** Plages du premier jour ouvert (lundi → dimanche) : elles servent de modèle en mode « mêmes horaires ». */
function plagesModele(horaires: HorairesSemaine, sauf?: number): Plage[] {
  const jour = JOURS_SEMAINE.find((j) => j.index !== sauf && horaires[j.index].ouvert) ?? JOURS_SEMAINE[0];
  return horaires[jour.index].plages;
}

const copie = (plages: Plage[]) => plages.map((p) => ({ ...p }));

/** « 9h », « 9h30 » : pour les étiquettes très courtes sous les jours. */
const heureCompacte = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
};

export function HorairesPage() {
  useTitle("Horaires et congés");
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Même clé que l'agenda : l'enregistrement met à jour les deux écrans.
  const clePro = ["my-pro", user?.id];
  const requetePro = useQuery({ queryKey: clePro, queryFn: getOrCreateMyPro, enabled: !!user });
  const pro = requetePro.data;
  const requeteHoraires = useHorairesSemaine(pro);
  const enregistres = requeteHoraires.data;

  const [horaires, setHoraires] = useState<HorairesSemaine | null>(null);
  const [mode, setMode] = useState<Mode>("identiques");
  const [note, setNote] = useState<string | null>(null);
  const modeInitialise = useRef(false);

  useEffect(() => {
    if (!enregistres) return;
    setHoraires(enregistres);
    // Le mode n'est déduit qu'au premier chargement : enregistrer ne doit pas faire basculer l'écran.
    if (!modeInitialise.current) {
      setMode(horairesIdentiques(enregistres) ? "identiques" : "differents");
      modeInitialise.current = true;
    }
  }, [enregistres]);

  const sauvegarder = useMutation({
    mutationFn: (semaine: HorairesSemaine) => enregistrerHorairesSemaine(pro!.id, semaine),
    onSuccess: (resume, semaine) => {
      queryClient.setQueryData(cleHorairesSemaine(pro!.id), semaine);
      queryClient.setQueryData(clePro, (ancien: typeof pro) => (ancien ? { ...ancien, ...resume } : ancien));
      queryClient.invalidateQueries({ queryKey: ["agenda"] });
      queryClient.invalidateQueries({ queryKey: ["pros"] });
      queryClient.invalidateQueries({ queryKey: ["page-publique"] });
    },
  });

  const semaine = useMemo(() => (horaires ? versSemaineType(horaires) : null), [horaires]);

  if (requetePro.isLoading || requeteHoraires.isLoading || (enregistres && !horaires)) {
    return <PageLoader variant="horaires" pleinEcran={false} />;
  }

  const erreurChargement = requetePro.error || requeteHoraires.error || !pro || !horaires;
  if (erreurChargement) {
    const enCours = requetePro.isFetching || requeteHoraires.isFetching;
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Vos horaires n'ont pas pu être chargés"
          action={
            <Button
              type="button"
              onClick={() => (requetePro.error || !pro ? requetePro.refetch() : requeteHoraires.refetch())}
              disabled={enCours}
            >
              {enCours ? "Nouvelle tentative…" : "Réessayer"}
            </Button>
          }
        >
          Vérifiez votre connexion puis réessayez.
        </EtatCarte>
      </main>
    );
  }

  const actuels = horaires!;
  const modifie = !!enregistres && !memesHoraires(actuels, enregistres);
  const joursOuverts = JOURS_SEMAINE.filter((j) => actuels[j.index].ouvert);
  const aucunJour = joursOuverts.length === 0;
  const erreurs = JOURS_SEMAINE.map((j) => ({ jour: j.index, erreur: erreurJour(actuels[j.index]) })).filter((e) => e.erreur);
  const invalide = aucunJour || erreurs.length > 0;

  /* ---------------------------------------------------------------- */
  /* Modifications                                                     */
  /* ---------------------------------------------------------------- */

  function modifier(transformer: (avant: HorairesSemaine) => HorairesSemaine, message: string | null = null) {
    if (sauvegarder.isSuccess || sauvegarder.isError) sauvegarder.reset();
    setNote(message);
    setHoraires((avant) => (avant ? transformer(avant) : avant));
  }

  function basculerJour(index: number) {
    modifier((avant) => {
      const ouvrir = !avant[index].ouvert;
      // En mode « mêmes horaires », un jour rouvert prend les horaires des autres jours.
      const plages = ouvrir && mode === "identiques" ? copie(plagesModele(avant, index)) : avant[index].plages;
      return { ...avant, [index]: { ouvert: ouvrir, plages } };
    });
  }

  function appliquerRaccourci(jours: readonly number[]) {
    modifier((avant) => {
      const modele = plagesModele(avant);
      const suivant: HorairesSemaine = {};
      for (let jour = 0; jour < 7; jour++) {
        const ouvert = jours.includes(jour);
        const plages = ouvert && !avant[jour].ouvert && mode === "identiques" ? copie(modele) : avant[jour].plages;
        suivant[jour] = { ouvert, plages };
      }
      return suivant;
    });
  }

  function changerPlages(index: number, plages: Plage[]) {
    modifier((avant) => {
      if (mode === "differents") return { ...avant, [index]: { ...avant[index], plages } };
      // Mêmes horaires : on applique aussi aux jours fermés, pour les retrouver à la réouverture.
      const suivant: HorairesSemaine = {};
      for (let jour = 0; jour < 7; jour++) suivant[jour] = { ...avant[jour], plages: copie(plages) };
      return suivant;
    });
  }

  function copierSurTous(index: number) {
    modifier(
      (avant) => {
        const suivant: HorairesSemaine = {};
        for (let jour = 0; jour < 7; jour++) suivant[jour] = { ...avant[jour], plages: copie(avant[index].plages) };
        return suivant;
      },
      `Les horaires du ${nomJour(index).toLowerCase()} ont été copiés sur tous les jours.`,
    );
  }

  function changerMode(suivant: Mode) {
    if (suivant === mode) return;
    setMode(suivant);
    if (suivant === "identiques" && !horairesIdentiques(actuels)) {
      const modele = JOURS_SEMAINE.find((j) => actuels[j.index].ouvert) ?? JOURS_SEMAINE[0];
      changerPlagesTous(actuels[modele.index].plages);
      setNote(`Les horaires du ${modele.label.toLowerCase()} s'appliquent désormais à tous vos jours.`);
    } else {
      setNote(null);
    }
  }

  function changerPlagesTous(plages: Plage[]) {
    if (sauvegarder.isSuccess || sauvegarder.isError) sauvegarder.reset();
    setHoraires((avant) => {
      if (!avant) return avant;
      const suivant: HorairesSemaine = {};
      for (let jour = 0; jour < 7; jour++) suivant[jour] = { ...avant[jour], plages: copie(plages) };
      return suivant;
    });
  }

  function annuler() {
    if (!enregistres) return;
    sauvegarder.reset();
    setHoraires(enregistres);
    setMode(horairesIdentiques(enregistres) ? "identiques" : "differents");
    setNote(null);
  }

  /* ---------------------------------------------------------------- */
  /* Statut de la barre d'action                                       */
  /* ---------------------------------------------------------------- */

  let statut: { texte: string; classe: string } | null = null;
  if (sauvegarder.isError) {
    const message = sauvegarder.error instanceof Error ? sauvegarder.error.message : "";
    statut = {
      texte: message.startsWith("La base") ? message : "L'enregistrement n'a pas abouti. Réessayez dans un instant.",
      classe: "text-alerte",
    };
  } else if (sauvegarder.isSuccess && !modifie) {
    statut = { texte: "Horaires enregistrés.", classe: "text-sauge font-semibold" };
  } else if (aucunJour) {
    statut = { texte: "Choisissez au moins un jour d'ouverture.", classe: "text-alerte" };
  } else if (erreurs.length > 0) {
    statut = { texte: `Vérifiez les horaires du ${nomJour(erreurs[0].jour).toLowerCase()}.`, classe: "text-alerte" };
  } else if (modifie) {
    statut = { texte: "Modifications non enregistrées", classe: "text-ink-muted" };
  }

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="max-w-3xl">
        <PageHeader
          titre="Horaires et congés"
          description="Vos horaires habituels, vos congés et vos exceptions servent à calculer les créneaux proposés à vos clientes."
        />

        <form
          className="mt-6 space-y-4 sm:space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalide && modifie) sauvegarder.mutate(actuels);
          }}
        >
          <ChoixJours horaires={actuels} onBasculer={basculerJour} onRaccourci={appliquerRaccourci} />

          <section className="rounded-lg border border-line bg-raised p-4 sm:p-6" aria-labelledby="titre-heures">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 id="titre-heures" className="font-display text-title-2 text-ink">
                  Vos horaires
                </h2>
                <p className="mt-1 text-small text-ink-muted">Au quart d'heure près. Ajoutez une pause si vous fermez à midi.</p>
              </div>
              <SelecteurMode mode={mode} onChange={changerMode} />
            </div>

            <p className="mt-3 min-h-0 text-small text-prune empty:hidden" aria-live="polite">
              {note}
            </p>

            {aucunJour ? (
              <p className="mt-5 rounded-md border border-dashed border-line px-4 py-6 text-center text-small text-ink-muted">
                Ouvrez au moins un jour pour définir vos horaires.
              </p>
            ) : mode === "identiques" ? (
              <div className="mt-5 rounded-md bg-surface p-4 sm:p-5">
                <EditeurPlages
                  nom="Tous les jours"
                  plages={plagesModele(actuels)}
                  onChange={(plages) => changerPlages(joursOuverts[0].index, plages)}
                />
                <p className="mt-4 text-small text-ink-muted">
                  Pour vos {joursOuverts.length} jour{joursOuverts.length > 1 ? "s" : ""} d'ouverture :{" "}
                  {joursOuverts.map((j) => j.court).join(" ")}
                </p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {JOURS_SEMAINE.map((jour) => (
                  <LigneJour
                    key={jour.index}
                    index={jour.index}
                    horaires={actuels}
                    onBasculer={() => basculerJour(jour.index)}
                    onChange={(plages) => changerPlages(jour.index, plages)}
                    onCopier={() => copierSurTous(jour.index)}
                  />
                ))}
              </ul>
            )}

            {!aucunJour && <ApercuSemaine horaires={actuels} />}
          </section>

          {/* Barre d'action : collée en bas d'écran sur mobile, carte flottante sur desktop. */}
          <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-raised px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-md lg:border lg:shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={cx("min-h-[18px] text-small", statut?.classe)} aria-live="polite">
                {statut?.texte}
              </p>
              <div className="flex items-center gap-2">
                {modifie && !sauvegarder.isPending && (
                  <button type="button" className={boutonSecondaire} onClick={annuler}>
                    Annuler
                  </button>
                )}
                <Button type="submit" disabled={sauvegarder.isPending || invalide || !modifie}>
                  {sauvegarder.isPending ? "Enregistrement…" : "Enregistrer les horaires"}
                </Button>
              </div>
            </div>
          </div>
        </form>

        {/*
          Hors du <form> des horaires : les congés s'enregistrent un par un, depuis leur propre panneau
          (un formulaire imbriqué déclencherait aussi l'enregistrement des horaires).
          Le calendrier reflète les horaires en cours de saisie, pour un aperçu immédiat.
        */}
        <div className="mt-6">
          <CongesExceptions proId={pro!.id} semaine={semaine!} />
        </div>
      </div>
    </main>
  );
}

/* ================================================================== */
/* Choix des jours : une capsule par jour, « vernie » quand il est ouvert */
/* ================================================================== */

type ChoixJoursProps = {
  horaires: HorairesSemaine;
  onBasculer: (index: number) => void;
  onRaccourci: (jours: readonly number[]) => void;
};

function ChoixJours({ horaires, onBasculer, onRaccourci }: ChoixJoursProps) {
  const ouverts = JOURS_SEMAINE.filter((j) => horaires[j.index].ouvert).map((j) => j.index);
  const total = dureeSemaine(horaires);

  return (
    <section className="rounded-lg border border-line bg-raised p-4 sm:p-6" aria-labelledby="titre-semaine">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="titre-semaine" className="font-display text-title-2 text-ink">
            Vos jours d'ouverture
          </h2>
          <p className="mt-1 text-small text-ink-muted">Touchez un jour pour l'ouvrir ou le fermer.</p>
        </div>
        <span className="shrink-0 whitespace-nowrap">
          <Badge ton={ouverts.length ? "prune" : "alerte"}>
            {ouverts.length} jour{ouverts.length > 1 ? "s" : ""} sur 7
          </Badge>
        </span>
      </div>

      <div role="group" aria-label="Jours d'ouverture" className="mt-6 grid grid-cols-7 gap-1.5 sm:gap-3">
        {JOURS_SEMAINE.map((jour) => {
          const { ouvert, plages } = horaires[jour.index];
          const debut = plages[0]?.debut ?? 0;
          const fin = plages[plages.length - 1]?.fin ?? 0;
          const pause = ouvert && plages.length > 1;
          return (
            <button
              key={jour.index}
              type="button"
              aria-pressed={ouvert}
              aria-label={`${jour.label} : ${ouvert ? "ouvert" : "fermé"}`}
              onClick={() => onBasculer(jour.index)}
              className="group flex flex-col items-center gap-2 rounded-md pb-1 pt-0.5 outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2 focus-visible:ring-offset-raised"
            >
              {/* L'arche : nude quand le jour est fermé, remplie de prune (comme un vernis) quand il est ouvert. */}
              <span
                aria-hidden="true"
                className={cx(
                  "relative block h-[76px] w-full max-w-[46px] rounded-b-lg rounded-t-full border transition-colors sm:h-24 sm:max-w-[58px]",
                  ouvert
                    ? "border-transparent bg-nude"
                    : "border-dashed border-line bg-surface group-hover:border-prune/40 group-hover:bg-prune-soft/50",
                )}
              >
                <span
                  className={cx(
                    "absolute inset-[3px] origin-bottom rounded-b-md rounded-t-full bg-prune transition-transform duration-300 ease-out motion-reduce:transition-none",
                    ouvert ? "scale-y-100" : "scale-y-0",
                  )}
                >
                  <span className="absolute left-[24%] top-[13%] h-[32%] w-[13%] rounded-full bg-white/30" />
                  {pause && (
                    <span className="absolute inset-x-[22%] top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-on-prune/70" />
                  )}
                </span>
                {!ouvert && (
                  <span className="absolute inset-0 flex items-center justify-center text-ink-muted/60 transition-colors group-hover:text-prune">
                    <IconePlus taille={16} />
                  </span>
                )}
              </span>

              <span className={cx("text-label", ouvert ? "text-ink" : "text-ink-muted")}>{jour.court}</span>
              <span className="min-h-[16px] text-[11px] leading-4 tabular-nums text-ink-muted sm:text-small">
                {ouvert ? (
                  <>
                    <span className="sm:hidden">{formatDuree(dureeJour(horaires[jour.index])).replace(" ", " ")}</span>
                    <span className="hidden sm:inline">
                      {heureCompacte(debut)}–{heureCompacte(fin)}
                    </span>
                  </>
                ) : (
                  "Fermé"
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Mobile : raccourcis sur une ligne qui défile ; ordinateur : retour à la ligne. */}
      <div
        className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        role="group"
        aria-label="Raccourcis"
      >
        {RACCOURCIS_JOURS.map((raccourci) => {
          const actif =
            raccourci.jours.length === ouverts.length && raccourci.jours.every((jour) => ouverts.includes(jour));
          return (
            <button
              key={raccourci.libelle}
              type="button"
              aria-pressed={actif}
              onClick={() => onRaccourci(raccourci.jours)}
              className={cx(
                "inline-flex h-9 flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-small transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                actif
                  ? "border-prune/40 bg-prune-soft font-semibold text-prune"
                  : "border-line bg-raised text-ink hover:border-ink-muted",
              )}
            >
              {actif && <IconeCoche taille={14} />}
              {raccourci.libelle}
            </button>
          );
        })}
      </div>

      <div
        className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-nude px-4 py-3"
        aria-live="polite"
      >
        <p className="text-small text-ink tabular-nums">{resumerSemaine(horaires)}</p>
        {total > 0 && (
          <p className="whitespace-nowrap text-small text-ink-muted">
            <span className="font-display text-body-lg text-ink tabular-nums">{formatDuree(total)}</span> par semaine
          </p>
        )}
      </div>
    </section>
  );
}

/* ================================================================== */
/* Mode : mêmes horaires chaque jour, ou un réglage par jour            */
/* ================================================================== */

function SelecteurMode({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div role="radiogroup" aria-label="Organisation des horaires" className="grid w-full grid-cols-2 rounded-full bg-nude p-1 sm:inline-grid sm:w-auto">
      {(
        [
          ["identiques", "Les mêmes chaque jour", "Identiques"],
          ["differents", "Différents selon les jours", "Jour par jour"],
        ] as const
      ).map(([valeur, libelle, libelleCourt]) => {
        const actif = mode === valeur;
        return (
          <button
            key={valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(valeur)}
            className={cx(
              "inline-flex h-10 items-center justify-center whitespace-nowrap rounded-full px-3 text-small transition-colors sm:px-4",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
              actif ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
            )}
          >
            <span className="sm:hidden">{libelleCourt}</span>
            <span className="hidden sm:inline">{libelle}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ================================================================== */
/* Une ligne par jour (mode « différents selon les jours »)            */
/* ================================================================== */

export type LigneJourProps = {
  index: number;
  horaires: HorairesSemaine;
  onBasculer: () => void;
  onChange: (plages: Plage[]) => void;
  onCopier: () => void;
};

export function LigneJour({ index, horaires, onBasculer, onChange, onCopier }: LigneJourProps) {
  const jour = horaires[index];
  const nom = nomJour(index);
  const duree = dureeJour(jour);
  const dejaPartout = JOURS_SEMAINE.every(
    (j) => j.index === index || JSON.stringify(horaires[j.index].plages) === JSON.stringify(jour.plages),
  );

  return (
    <li className="grid gap-3 py-4 sm:grid-cols-[150px_1fr] sm:gap-6">
      <div className="sm:pt-7">
        <Interrupteur
          compact
          actif={jour.ouvert}
          onChange={onBasculer}
          libelle={nom}
          description={jour.ouvert ? formatDuree(duree) : "Fermé"}
        />
      </div>

      {jour.ouvert ? (
        <div>
          <EditeurPlages nom={nom} plages={jour.plages} onChange={onChange} erreur={erreurJour(jour)} />
          <button
            type="button"
            onClick={onCopier}
            disabled={dejaPartout}
            className="mt-3 inline-flex items-center gap-1.5 rounded-sm text-small font-semibold text-prune transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune disabled:cursor-default disabled:font-normal disabled:text-ink-muted"
          >
            <IconeCopier />
            {dejaPartout ? "Mêmes horaires que les autres jours" : "Copier sur tous les jours"}
          </button>
        </div>
      ) : (
        <p className="self-center text-small text-ink-muted sm:pt-7">Aucun créneau ne sera proposé ce jour-là.</p>
      )}
    </li>
  );
}

/* ================================================================== */
/* Saisie des plages : ouverture → fermeture, avec pause facultative    */
/* ================================================================== */

/**
 * Garde les bornes dans l'ordre (au moins 15 min d'écart) après la modification de l'une d'elles :
 * les suivantes sont repoussées, puis les précédentes ramenées si l'on bute sur la dernière heure possible.
 */
function ajuster(bornes: number[], position: number, valeur: number) {
  const b = [...bornes];
  b[position] = valeur;
  for (let i = position + 1; i < b.length; i++) b[i] = Math.max(b[i], b[i - 1] + PAS_MINUTES);
  for (let i = position - 1; i >= 0; i--) b[i] = Math.min(b[i], b[i + 1] - PAS_MINUTES);
  if (b[b.length - 1] > HEURE_MAX) {
    b[b.length - 1] = HEURE_MAX;
    for (let i = b.length - 2; i >= 0; i--) b[i] = Math.min(b[i], b[i + 1] - PAS_MINUTES);
  }
  if (b[0] < HEURE_MIN) {
    b[0] = HEURE_MIN;
    for (let i = 1; i < b.length; i++) b[i] = Math.max(b[i], b[i - 1] + PAS_MINUTES);
  }
  return b;
}

const versBornes = (plages: Plage[]) => plages.flatMap((p) => [p.debut, p.fin]);
const depuisBornes = (b: number[]): Plage[] =>
  b.length === 4 ? [{ debut: b[0], fin: b[1] }, { debut: b[2], fin: b[3] }] : [{ debut: b[0], fin: b[1] }];

type EditeurPlagesProps = {
  nom: string;
  plages: Plage[];
  onChange: (plages: Plage[]) => void;
  erreur?: string | null;
};

function EditeurPlages({ nom, plages, onChange, erreur }: EditeurPlagesProps) {
  const bornes = versBornes(plages);
  const avecPause = plages.length === 2;
  const modifierBorne = (position: number) => (valeur: number) => onChange(depuisBornes(ajuster(bornes, position, valeur)));
  const pausePossible = plages[0] && plages[0].fin - plages[0].debut >= 2 * 60;
  const idErreur = useId();

  return (
    <div aria-describedby={erreur ? idErreur : undefined}>
      <div className="grid max-w-md grid-cols-[1fr_auto_1fr] items-end gap-2">
        <ChampHeure libelle="Ouverture" nom={nom} valeur={bornes[0]} onChange={modifierBorne(0)} />
        <Tiret />
        <ChampHeure
          libelle={avecPause ? "Début de pause" : "Fermeture"}
          nom={nom}
          valeur={bornes[1]}
          onChange={modifierBorne(1)}
        />
      </div>

      {avecPause && (
        <>
          <div className="my-3 flex max-w-md items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 border-t border-dashed border-line" />
            <span className="rounded-full bg-nude px-3 py-0.5 text-label text-ink-muted">
              Pause · {formatDuree(bornes[2] - bornes[1])}
            </span>
            <span className="h-px flex-1 border-t border-dashed border-line" />
          </div>
          <div className="grid max-w-md grid-cols-[1fr_auto_1fr] items-end gap-2">
            <ChampHeure libelle="Reprise" nom={nom} valeur={bornes[2]} onChange={modifierBorne(2)} />
            <Tiret />
            <ChampHeure libelle="Fermeture" nom={nom} valeur={bornes[3]} onChange={modifierBorne(3)} />
          </div>
        </>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {avecPause ? (
          <button type="button" className={lienDiscret} onClick={() => onChange(retirerPause(plages))}>
            Retirer la pause
          </button>
        ) : (
          <button
            type="button"
            className={lienDiscret}
            onClick={() => onChange(ajouterPause(plages[0]))}
            disabled={!pausePossible}
            title={pausePossible ? undefined : "Une pause demande au moins deux heures d'ouverture."}
          >
            <IconePlus taille={16} />
            Ajouter une pause
          </button>
        )}
      </div>

      {erreur && (
        <p id={idErreur} className="mt-2 text-small text-alerte">
          {erreur}
        </p>
      )}
    </div>
  );
}

const lienDiscret = cx(
  "inline-flex items-center gap-1 rounded-sm text-small text-ink-muted underline-offset-2 transition-colors",
  "hover:text-prune hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:no-underline disabled:hover:text-ink-muted",
);

const Tiret = () => (
  <span aria-hidden="true" className="pb-3 text-ink-muted">
    –
  </span>
);

type ChampHeureProps = { libelle: string; nom: string; valeur: number; onChange: (minutes: number) => void };

function ChampHeure({ libelle, nom, valeur, onChange }: ChampHeureProps) {
  // Une valeur héritée hors grille (ex. ouverture à minuit) reste affichée telle quelle.
  const options = HEURES_POSSIBLES.includes(valeur)
    ? HEURES_POSSIBLES
    : [...HEURES_POSSIBLES, valeur].sort((a, b) => a - b);
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-label text-ink-muted">{libelle}</span>
      <span className="relative">
        <select
          value={valeur}
          aria-label={`${nom}, ${libelle.toLowerCase()}`}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-11 w-full appearance-none rounded-sm border border-line bg-raised pl-3 pr-9 text-ink tabular-nums transition-colors hover:border-ink-muted focus:border-prune focus:outline-none focus:ring-2 focus:ring-prune-soft"
        >
          {options.map((minutes) => (
            <option key={minutes} value={minutes}>
              {versHeure(minutes)}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-muted">
          <IconeChevronBas />
        </span>
      </span>
    </label>
  );
}

/* ================================================================== */
/* Aperçu : la semaine en un coup d'œil                                */
/* ================================================================== */

function ApercuSemaine({ horaires }: { horaires: HorairesSemaine }) {
  const plagesOuvertes = JOURS_SEMAINE.flatMap((j) => (horaires[j.index].ouvert ? horaires[j.index].plages : []));
  const debut = Math.min(8 * 60, ...plagesOuvertes.map((p) => Math.floor(p.debut / 60) * 60));
  const fin = Math.max(20 * 60, ...plagesOuvertes.map((p) => Math.ceil(p.fin / 60) * 60));
  const amplitude = fin - debut;
  const position = (minutes: number) => `${((minutes - debut) / amplitude) * 100}%`;
  const pas = amplitude > 12 * 60 ? 180 : 120;
  const graduations: number[] = [];
  for (let m = Math.ceil(debut / pas) * pas; m <= fin; m += pas) graduations.push(m);

  return (
    <figure className="mt-6 border-t border-line pt-5">
      <figcaption className="text-label text-ink-muted">La semaine en un coup d'œil</figcaption>
      <div className="mt-3 grid grid-cols-[40px_1fr] gap-x-3 gap-y-2 sm:grid-cols-[48px_1fr_auto]">
        <span />
        <span className="relative h-4 text-[11px] text-ink-muted tabular-nums">
          {graduations.map((m) => (
            <span key={m} className="absolute -translate-x-1/2" style={{ left: position(m) }}>
              {m / 60}h
            </span>
          ))}
        </span>
        <span className="hidden sm:block" />

        {JOURS_SEMAINE.map((jour) => {
          const { ouvert, plages } = horaires[jour.index];
          return (
            <div key={jour.index} className="contents">
              <span className={cx("text-small", ouvert ? "text-ink" : "text-ink-muted")}>{jour.court}</span>
              <span className="relative my-auto h-3 rounded-full bg-nude">
                {graduations.map((m) => (
                  <span key={m} className="absolute inset-y-0 w-px bg-raised/80" style={{ left: position(m) }} />
                ))}
                {ouvert &&
                  plages.map((p) => (
                    <span
                      key={p.debut}
                      className="absolute inset-y-0 rounded-full bg-prune transition-all duration-300"
                      style={{ left: position(p.debut), width: `${((p.fin - p.debut) / amplitude) * 100}%` }}
                    />
                  ))}
              </span>
              <span className="hidden whitespace-nowrap text-small tabular-nums text-ink-muted sm:block">
                {ouvert ? plages.map((p) => `${versHeure(p.debut)}–${versHeure(p.fin)}`).join(" · ") : "Fermé"}
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

const IconeCopier = () => (
  <Icone taille={16}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </Icone>
);
