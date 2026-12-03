import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AvatarPersonne } from "@/components/equipe/Avatar";
import { boutonIcone, boutonSecondaire, cx, IconeChevronGauche } from "@/components/espace/EspaceUI";
import { formatHeure } from "@/lib/affichage";
import { codeEquipe, messageEquipe, trierEquipe, type Collaborateur } from "@/lib/equipe";
import { attribuerRendezVous, clePlanningEquipe, planningEquipe, type RendezVousEquipe } from "@/lib/equipeService";
import { jourIso } from "@/lib/exceptionsPlanningService";

const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

/** Lundi de la semaine, à minuit (heure locale). */
export function lundiDe(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

const ajouterJours = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

/** Rendez-vous de la semaine rangés par jour, puis par heure. */
export function parJour(rdv: RendezVousEquipe[]) {
  const jours = new Map<string, RendezVousEquipe[]>();
  for (const r of rdv.filter((x) => !x.annule)) {
    const cle = jourIso(new Date(r.debut));
    jours.set(cle, [...(jours.get(cle) ?? []), r]);
  }
  return [...jours.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/**
 * Planning de la semaine, toute l'équipe : qui reçoit qui.
 * Un rendez-vous se confie à une autre personne ; si elle est déjà prise, on demande confirmation.
 */
export function PlanningEquipe({ proId, equipe }: { proId: string; equipe: Collaborateur[] }) {
  const queryClient = useQueryClient();
  const [lundi, setLundi] = useState(() => lundiDe(new Date()));
  const debut = lundi.toISOString();
  const fin = ajouterJours(lundi, 7).toISOString();
  const cle = clePlanningEquipe(proId, debut);
  const planning = useQuery({ queryKey: cle, queryFn: () => planningEquipe(proId, debut, fin) });
  const personnes = useMemo(() => trierEquipe(equipe), [equipe]);
  const titulaire = personnes.find((p) => p.titulaire);
  const qui = (r: RendezVousEquipe) => personnes.find((p) => p.id === (r.collaborateurId ?? titulaire?.id)) ?? titulaire;
  const [conflit, setConflit] = useState<{ rdv: string; collaborateur: string } | null>(null);

  const attribution = useMutation({
    mutationFn: ({ rdv, collaborateur, forcer }: { rdv: string; collaborateur: string; forcer: boolean }) => attribuerRendezVous(rdv, collaborateur, forcer),
    onSuccess: () => {
      setConflit(null);
      return queryClient.invalidateQueries({ queryKey: cle });
    },
    onError: (e, v) => {
      if (codeEquipe(e) === "creneau_indisponible" && !v.forcer) setConflit({ rdv: v.rdv, collaborateur: v.collaborateur });
    },
  });

  const jours = parJour(planning.data ?? []);
  const compte = (id: string) => (planning.data ?? []).filter((r) => !r.annule && qui(r)?.id === id).length;

  return (
    <section aria-labelledby="titre-planning-equipe" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="titre-planning-equipe" className="font-display text-title-2 text-ink">
            Planning de l'équipe
          </h2>
          <p className="mt-1 text-small text-ink-muted">
            Semaine du {jourMois.format(lundi)} au {jourMois.format(ajouterJours(lundi, 6))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Semaine précédente" className={boutonIcone} onClick={() => setLundi((l) => ajouterJours(l, -7))}>
            <IconeChevronGauche />
          </button>
          <button type="button" className={cx(boutonSecondaire, "h-11")} onClick={() => setLundi(lundiDe(new Date()))}>
            Cette semaine
          </button>
          <button type="button" aria-label="Semaine suivante" className={boutonIcone} onClick={() => setLundi((l) => ajouterJours(l, 7))}>
            <span className="rotate-180">
              <IconeChevronGauche />
            </span>
          </button>
        </div>
      </div>

      <ul aria-label="Rendez-vous de la semaine par personne" className="mt-4 flex flex-wrap gap-2">
        {personnes
          .filter((p) => p.actif)
          .map((p) => (
            <li key={p.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-raised py-1 pl-1 pr-3 text-small">
              <AvatarPersonne prenom={p.prenom} couleur={p.couleur} taille={24} />
              <span className="font-semibold text-ink">{p.prenom}</span>
              <span className="text-ink-muted">
                {compte(p.id)} rendez-vous
              </span>
            </li>
          ))}
      </ul>

      {planning.isError && (
        <p role="alert" className="mt-4 text-small text-alerte">
          Le planning n'a pas pu se charger.
        </p>
      )}
      {planning.isSuccess && jours.length === 0 && <p className="mt-6 rounded-lg bg-nude p-5 text-ink">Aucun rendez-vous cette semaine.</p>}

      <div className="mt-6 grid gap-6">
        {jours.map(([iso, liste]) => (
          <section key={iso} aria-label={jourLong.format(new Date(`${iso}T12:00:00`))}>
            <h3 className="font-semibold text-ink first-letter:uppercase">{jourLong.format(new Date(`${iso}T12:00:00`))}</h3>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-raised">
              {liste.map((r) => {
                const personne = qui(r);
                const enConflit = conflit?.rdv === r.id;
                const cible = enConflit ? personnes.find((p) => p.id === conflit.collaborateur) : null;
                return (
                  <li key={r.id} className="relative grid gap-3 py-3 pl-5 pr-3 sm:grid-cols-[120px_1fr_200px] sm:items-center">
                    <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-r-full" style={{ backgroundColor: personne?.couleur }} />
                    <span className="font-semibold tabular-nums text-ink">
                      {formatHeure(r.debut)} – {formatHeure(r.fin)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{r.client || "Client"}</span>
                      <span className="block truncate text-small text-ink-muted">{r.prestation}</span>
                    </span>
                    <label className="flex items-center gap-2 text-small text-ink-muted">
                      <span className="sr-only">Confié à</span>
                      <span aria-hidden="true">Avec</span>
                      <select
                        className="h-11 min-w-0 flex-1 rounded-md border border-line bg-raised px-3 text-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
                        value={personne?.id ?? ""}
                        disabled={attribution.isPending}
                        onChange={(e) => attribution.mutate({ rdv: r.id, collaborateur: e.target.value, forcer: false })}
                      >
                        {personnes
                          .filter((p) => p.actif || p.id === personne?.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.titulaire ? `${p.prenom} (vous)` : p.prenom}
                            </option>
                          ))}
                      </select>
                    </label>
                    {enConflit && cible && (
                      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md bg-nude px-3 py-2 text-small text-ink sm:col-span-3">
                        <span className="flex-1">{cible.prenom} a déjà un rendez-vous à ce moment-là.</span>
                        <button type="button" className={cx(boutonSecondaire, "h-9")} onClick={() => setConflit(null)}>
                          Annuler
                        </button>
                        <button
                          type="button"
                          className={cx(boutonSecondaire, "h-9")}
                          onClick={() => attribution.mutate({ rdv: r.id, collaborateur: cible.id, forcer: true })}
                        >
                          Confier quand même
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {attribution.isError && codeEquipe(attribution.error) !== "creneau_indisponible" && (
        <p role="alert" className="mt-3 text-small text-alerte">
          {messageEquipe(attribution.error)}
        </p>
      )}
    </section>
  );
}
