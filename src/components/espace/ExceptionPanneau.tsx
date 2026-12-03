import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { IconeAlerte, IconeCorbeille, boutonAlerte, boutonAlertePlein, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, Intertitre, Panneau } from "@/components/espace/Formulaire";
import {
  aujourdhuiIso,
  compterRendezVous,
  dateDepuisIso,
  decalerJour,
  enregistrerException,
  nbJours,
  supprimerException,
  versHeure,
  versMinutes,
  type ExceptionPlanning,
  type SemaineType,
  type TypeException,
} from "@/lib/exceptionsPlanningService";

/** Quarts d'heure de 06:00 à 23:00. */
const QUARTS = Array.from({ length: (23 - 6) * 4 + 1 }, (_, i) => 6 * 60 + i * 15);

const TYPES: Array<{ valeur: TypeException; libelle: string; aide: string }> = [
  { valeur: "conges", libelle: "Congés", aide: "Fermé toute la journée, sur un ou plusieurs jours." },
  { valeur: "fermeture", libelle: "Fermeture", aide: "Une journée ou quelques heures : formation, rendez-vous personnel…" },
  { valeur: "ouverture", libelle: "Ouverture", aide: "Ouvrir un jour habituellement fermé, ou changer vos horaires ce jour-là." },
];

const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
export const formatJourLong = (iso: string) => jourLong.format(dateDepuisIso(iso));

/** Phrase de récapitulatif, aussi utilisée dans la liste. */
export function resumerException(e: Pick<ExceptionPlanning, "type" | "dateDebut" | "dateFin" | "heureDebut" | "heureFin">) {
  const plusieurs = e.dateFin > e.dateDebut;
  const periode = plusieurs
    ? `du ${formatJourLong(e.dateDebut)} au ${formatJourLong(e.dateFin)}`
    : `le ${formatJourLong(e.dateDebut)}`;
  const heures = e.heureDebut && e.heureFin ? ` de ${e.heureDebut} à ${e.heureFin}` : "";
  if (e.type === "ouverture") return `Ouvert exceptionnellement ${periode}${heures}.`;
  if (e.type === "conges") {
    const n = nbJours(e.dateDebut, e.dateFin);
    return `En congés ${periode}${plusieurs ? ` — ${n} jours` : ""}.`;
  }
  return heures
    ? `Fermé ${periode}${heures}${plusieurs ? ", chaque jour" : ""}.`
    : `Fermé ${periode}${plusieurs ? ` — ${nbJours(e.dateDebut, e.dateFin)} jours` : ""}.`;
}

type Props = {
  proId: string;
  semaine: SemaineType;
  /** null = nouvelle exception, préremplie avec dateInitiale et typeInitial. */
  exception: ExceptionPlanning | null;
  dateInitiale?: string;
  typeInitial?: TypeException;
  /** Pour « Bloquer un créneau » : ouvre une fermeture sur ces heures plutôt que sur la journée. */
  heuresInitiales?: { debut: string; fin: string };
  onFermer: () => void;
};

export function ExceptionPanneau({ proId, semaine, exception, dateInitiale, typeInitial, heuresInitiales, onFermer }: Props) {
  const queryClient = useQueryClient();
  const aujourdhui = aujourdhuiIso();
  const debutInitial = exception?.dateDebut ?? dateInitiale ?? aujourdhui;

  const [type, setType] = useState<TypeException>(exception?.type ?? typeInitial ?? "conges");
  const [dateDebut, setDateDebut] = useState(debutInitial);
  const [dateFin, setDateFin] = useState(exception?.dateFin ?? debutInitial);
  const [journeeEntiere, setJourneeEntiere] = useState(exception ? !exception.heureDebut : !heuresInitiales);
  const [heureDebut, setHeureDebut] = useState(
    exception?.heureDebut ?? heuresInitiales?.debut ?? (type === "ouverture" ? versHeure(semaine.heureOuverture * 60) : "12:00"),
  );
  const [heureFin, setHeureFin] = useState(
    exception?.heureFin ?? heuresInitiales?.fin ?? (type === "ouverture" ? versHeure(semaine.heureFermeture * 60) : "14:00"),
  );
  const [motif, setMotif] = useState(exception?.motif ?? "");
  const [tentee, setTentee] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);

  const avecHeures = type === "ouverture" || (type === "fermeture" && !journeeEntiere);
  const finEffective = type === "ouverture" ? dateDebut : dateFin;

  function changerType(nouveau: TypeException) {
    setType(nouveau);
    if (nouveau === "ouverture") {
      setDateFin(dateDebut);
      setHeureDebut(versHeure(semaine.heureOuverture * 60));
      setHeureFin(versHeure(semaine.heureFermeture * 60));
    } else if (nouveau === "fermeture" && type === "ouverture") {
      setHeureDebut("12:00");
      setHeureFin("14:00");
    }
  }

  function changerDebut(valeur: string) {
    setDateDebut(valeur);
    if (valeur && (dateFin < valeur || type === "ouverture")) setDateFin(valeur);
  }

  /* ---------- Validation ---------- */
  const erreurs: Record<string, string> = {};
  const nouvelleOuFuture = !exception || exception.dateFin >= aujourdhui;
  if (!dateDebut) erreurs.dateDebut = "Choisissez une date.";
  else if (nouvelleOuFuture && finEffective < aujourdhui) erreurs.dateDebut = "Choisissez une date à partir d'aujourd'hui.";
  if (type !== "ouverture") {
    if (!dateFin) erreurs.dateFin = "Choisissez une date de fin.";
    else if (dateFin < dateDebut) erreurs.dateFin = "La fin doit être après le début.";
    else if (nbJours(dateDebut, dateFin) > 366) erreurs.dateFin = "Une période d'un an au maximum.";
  }
  if (avecHeures && versMinutes(heureFin) <= versMinutes(heureDebut)) erreurs.heures = "L'heure de fin doit être après l'heure de début.";
  const invalide = Object.keys(erreurs).length > 0;
  const erreur = (cle: string) => (tentee ? erreurs[cle] : undefined);

  /* ---------- Rendez-vous déjà pris sur la période ---------- */
  const periode = invalide
    ? null
    : {
        debut: dateDepuisIso(dateDebut, avecHeures ? heureDebut : "00:00").toISOString(),
        fin: avecHeures
          ? dateDepuisIso(finEffective, heureFin).toISOString()
          : dateDepuisIso(decalerJour(finEffective, 1)).toISOString(),
      };
  const verifierRdv = type !== "ouverture" && !!periode;
  const { data: rdvConcernes } = useQuery({
    queryKey: ["rdv-sur-periode", proId, periode?.debut, periode?.fin],
    queryFn: () => compterRendezVous(proId, periode!.debut, periode!.fin),
    enabled: verifierRdv,
    staleTime: 30_000,
  });

  /* ---------- Enregistrement ---------- */
  const invalider = () => {
    queryClient.invalidateQueries({ queryKey: ["exceptions-planning", proId] });
    queryClient.invalidateQueries({ queryKey: ["agenda"] });
  };

  const enregistrer = useMutation({
    mutationFn: () =>
      enregistrerException(
        proId,
        {
          type,
          dateDebut,
          dateFin: finEffective,
          heureDebut: avecHeures ? heureDebut : null,
          heureFin: avecHeures ? heureFin : null,
          motif,
        },
        exception?.id,
      ),
    onSuccess: () => {
      invalider();
      onFermer();
    },
  });

  const supprimer = useMutation({
    mutationFn: () => supprimerException(exception!.id),
    onSuccess: () => {
      invalider();
      onFermer();
    },
  });

  function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTentee(true);
    if (!invalide) enregistrer.mutate();
  }

  const jourHabituellementOuvert =
    !!dateDebut && semaine.joursOuverts.includes(dateDepuisIso(dateDebut).getDay());

  /* ---------- Pied ---------- */
  const pied = confirmerSuppression ? (
    <div className="flex flex-wrap items-center justify-between gap-3" role="alert">
      <p className="min-w-0 flex-1 text-small text-ink">
        Supprimer cette exception ? Vos horaires habituels s'appliqueront de nouveau.
      </p>
      <div className="flex gap-2">
        <button type="button" className={boutonSecondaire} onClick={() => setConfirmerSuppression(false)}>
          Garder
        </button>
        <button type="button" className={boutonAlertePlein} disabled={supprimer.isPending} onClick={() => supprimer.mutate()}>
          {supprimer.isPending ? "Suppression…" : "Supprimer"}
        </button>
      </div>
    </div>
  ) : (
    <div className="space-y-2">
      {(enregistrer.isError || supprimer.isError) && (
        <p className="text-small text-alerte" role="alert">
          L'enregistrement n'a pas abouti. Réessayez dans un instant.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {exception ? (
          <button type="button" className={boutonAlerte} onClick={() => setConfirmerSuppression(true)}>
            <IconeCorbeille taille={18} />
            Supprimer
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button type="button" className={boutonSecondaire} onClick={onFermer}>
            Annuler
          </button>
          <Button type="submit" disabled={enregistrer.isPending}>
            {enregistrer.isPending ? "Enregistrement…" : exception ? "Enregistrer" : "Ajouter"}
          </Button>
        </div>
      </div>
    </div>
  );

  const optionsHeures = (filtre: (minutes: number) => boolean, actuelle: string) =>
    [...new Set([...QUARTS.filter(filtre), versMinutes(actuelle)])]
      .sort((a, b) => a - b)
      .map((minutes) => ({ valeur: versHeure(minutes), libelle: versHeure(minutes) }));

  return (
    <Panneau
      titre={exception ? "Modifier l'exception" : "Congés ou exception"}
      sousTitre="Vos créneaux en ligne s'adaptent automatiquement."
      onFermer={onFermer}
      onSubmit={soumettre}
      pied={pied}
    >
      <div className="space-y-8">
        {/* Type */}
        <section>
          <Intertitre>Type</Intertitre>
          <div role="radiogroup" aria-label="Type d'exception" className="grid gap-2 sm:grid-cols-3">
            {TYPES.map((option) => {
              const actif = option.valeur === type;
              return (
                <button
                  key={option.valeur}
                  type="button"
                  role="radio"
                  aria-checked={actif}
                  onClick={() => changerType(option.valeur)}
                  className={cx(
                    "rounded-md border p-3 text-left transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                    actif ? "border-2 border-prune bg-raised" : "border-line bg-raised hover:bg-nude",
                  )}
                >
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    <PastilleType type={option.valeur} />
                    {option.libelle}
                  </span>
                  <span className="mt-1 block text-small text-ink-muted">{option.aide}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quand */}
        <section className="space-y-4">
          <Intertitre>Quand</Intertitre>
          {type === "ouverture" ? (
            <Champ
              libelle="Le"
              type="date"
              value={dateDebut}
              min={nouvelleOuFuture ? aujourdhui : undefined}
              onChange={(e) => changerDebut(e.target.value)}
              erreur={erreur("dateDebut")}
              className="max-w-[240px]"
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Champ
                libelle="Du"
                type="date"
                value={dateDebut}
                min={nouvelleOuFuture ? aujourdhui : undefined}
                onChange={(e) => changerDebut(e.target.value)}
                erreur={erreur("dateDebut")}
              />
              <Champ
                libelle="Au"
                type="date"
                value={dateFin}
                min={dateDebut || undefined}
                onChange={(e) => setDateFin(e.target.value)}
                erreur={erreur("dateFin")}
              />
            </div>
          )}

          {type === "fermeture" && (
            <div role="radiogroup" aria-label="Durée de la fermeture" className="inline-flex rounded-full bg-nude p-1">
              {[
                { entiere: true, libelle: "Toute la journée" },
                { entiere: false, libelle: "Certaines heures" },
              ].map((option) => {
                const actif = journeeEntiere === option.entiere;
                return (
                  <button
                    key={option.libelle}
                    type="button"
                    role="radio"
                    aria-checked={actif}
                    onClick={() => setJourneeEntiere(option.entiere)}
                    className={cx(
                      "h-9 rounded-full px-4 text-small transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                      actif ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
                    )}
                  >
                    {option.libelle}
                  </button>
                );
              })}
            </div>
          )}

          {avecHeures && (
            <div>
              <div className="grid grid-cols-2 gap-3">
                <ChampSelect
                  libelle={type === "ouverture" ? "Ouverture" : "Fermé de"}
                  value={heureDebut}
                  onChange={(e) => setHeureDebut(e.target.value)}
                  options={optionsHeures((m) => m < 23 * 60, heureDebut)}
                />
                <ChampSelect
                  libelle={type === "ouverture" ? "Fermeture" : "à"}
                  value={heureFin}
                  onChange={(e) => setHeureFin(e.target.value)}
                  options={optionsHeures((m) => m > versMinutes(heureDebut), heureFin)}
                  erreur={erreur("heures")}
                />
              </div>
              {type === "fermeture" && dateFin > dateDebut && (
                <p className="mt-2 text-small text-ink-muted">Ces heures sont fermées chaque jour de la période.</p>
              )}
            </div>
          )}
        </section>

        {/* Motif */}
        <section>
          <Intertitre>Note</Intertitre>
          <Champ
            libelle="Motif"
            facultatif
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder={type === "conges" ? "Vacances" : type === "fermeture" ? "Formation" : "Marché de Noël"}
            maxLength={80}
            aide="Visible uniquement par vous, dans votre agenda. Vos clients voient seulement que le créneau n'est pas disponible."
          />
        </section>

        {/* Récapitulatif et alertes */}
        {!invalide && (
          <section className="space-y-2" aria-live="polite">
            <p className="rounded-md bg-nude px-4 py-3 text-small text-ink tabular-nums">
              {resumerException({
                type,
                dateDebut,
                dateFin: finEffective,
                heureDebut: avecHeures ? heureDebut : null,
                heureFin: avecHeures ? heureFin : null,
              })}
            </p>
            {type === "ouverture" && jourHabituellementOuvert && (
              <Note>Ce jour est habituellement ouvert : ces horaires remplaceront vos horaires habituels.</Note>
            )}
            {verifierRdv && !!rdvConcernes && rdvConcernes > 0 && (
              <Note alerte>
                {rdvConcernes} rendez-vous {rdvConcernes > 1 ? "sont déjà pris" : "est déjà pris"} sur cette période. Ils ne
                sont pas annulés automatiquement : pensez à prévenir vos clients depuis l'agenda.
              </Note>
            )}
          </section>
        )}
      </div>
    </Panneau>
  );
}

function Note({ children, alerte }: { children: ReactNode; alerte?: boolean }) {
  return (
    <p
      role={alerte ? "alert" : undefined}
      className={cx(
        "flex items-start gap-2 rounded-md border px-4 py-3 text-small",
        alerte ? "border-alerte bg-raised text-ink" : "border-line bg-raised text-ink",
      )}
    >
      <span className={cx("mt-px flex-none", alerte ? "text-alerte" : "text-prune")}>
        <IconeAlerte taille={16} />
      </span>
      <span>{children}</span>
    </p>
  );
}

/** Repère de couleur d'un type d'exception (mêmes codes que le calendrier). */
export function PastilleType({ type }: { type: TypeException }) {
  const couleurs: Record<TypeException, string> = {
    conges: "bg-prune",
    fermeture: "bg-corail",
    ouverture: "bg-sauge",
  };
  return <span aria-hidden="true" className={cx("inline-block h-2.5 w-2.5 flex-none rounded-full", couleurs[type])} />;
}
