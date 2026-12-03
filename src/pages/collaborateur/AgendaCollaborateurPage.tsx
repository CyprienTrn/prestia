import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { boutonIcone, boutonSecondaire, cx, IconeChevronGauche, IconeTelephone } from "@/components/espace/EspaceUI";
import { lundiDe, parJour } from "@/components/equipe/PlanningEquipe";
import { useTitle } from "@/hooks/useTitle";
import { formatDuree, formatHeure, formatPrix } from "@/lib/affichage";
import { messageEquipe } from "@/lib/equipe";
import { monAgenda, type RendezVousCollaborateur } from "@/lib/equipeService";
import { jourIso } from "@/lib/exceptionsPlanningService";
import { resumerSemaine } from "@/lib/horairesSemaine";
import { useMoiEquipe } from "@/pages/collaborateur/EspaceCollaborateur";

const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const ajouterJours = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

/** Espace collaborateur : ses rendez-vous de la semaine (route /collaborateur). */
export function AgendaCollaborateurPage() {
  useTitle("Mon agenda");
  const moi = useMoiEquipe();
  const [lundi, setLundi] = useState(() => lundiDe(new Date()));
  const debut = lundi.toISOString();
  const fin = ajouterJours(lundi, 7).toISOString();
  const agenda = useQuery({ queryKey: ["mon-agenda-equipe", moi.id, debut], queryFn: () => monAgenda(debut, fin) });
  const aujourdhui = jourIso(new Date());
  const jours = parJour(
    (agenda.data ?? []).map((r) => ({ id: r.id, debut: r.debut, fin: r.fin, prestation: r.prestation, client: r.client, collaborateurId: moi.id, annule: r.annule })),
  );
  const parId = new Map((agenda.data ?? []).map((r) => [r.id, r]));
  const total = (agenda.data ?? []).filter((r) => !r.annule).length;

  return (
    <section aria-labelledby="titre-agenda">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="titre-agenda" className="font-display text-title-2 text-ink">
            Semaine du {jourMois.format(lundi)}
          </h2>
          <p className="mt-1 text-small text-ink-muted">
            {total} rendez-vous · {moi.horaires ? resumerSemaine(moi.horaires).replace(/^Ouvert/, "Présent") : "Vous suivez les horaires du salon."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Semaine précédente" className={boutonIcone} onClick={() => setLundi((l) => ajouterJours(l, -7))}>
            <IconeChevronGauche />
          </button>
          <button type="button" className={boutonSecondaire} onClick={() => setLundi(lundiDe(new Date()))}>
            Cette semaine
          </button>
          <button type="button" aria-label="Semaine suivante" className={boutonIcone} onClick={() => setLundi((l) => ajouterJours(l, 7))}>
            <span className="rotate-180">
              <IconeChevronGauche />
            </span>
          </button>
        </div>
      </div>

      {agenda.isError && (
        <p role="alert" className="mt-6 text-alerte">
          {messageEquipe(agenda.error, "Votre agenda n'a pas pu se charger.")}
        </p>
      )}
      {agenda.isSuccess && total === 0 && <p className="mt-6 rounded-lg bg-nude p-5 text-ink">Aucun rendez-vous cette semaine.</p>}

      <div className="mt-6 grid gap-6">
        {jours.map(([iso, liste]) => (
          <section key={iso} aria-label={jourLong.format(new Date(`${iso}T12:00:00`))}>
            <h3 className="flex items-center gap-2 font-semibold text-ink">
              {majuscule(jourLong.format(new Date(`${iso}T12:00:00`)))}
              {iso === aujourdhui && <span className="rounded-full bg-prune-soft px-2.5 py-0.5 text-label text-prune">Aujourd'hui</span>}
            </h3>
            <ul className="mt-2 grid gap-2">
              {liste.map((x) => (
                <CarteRendezVous key={x.id} rdv={parId.get(x.id)!} couleur={moi.couleur} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

function CarteRendezVous({ rdv, couleur }: { rdv: RendezVousCollaborateur; couleur: string }) {
  const duree = Math.round((Date.parse(rdv.fin) - Date.parse(rdv.debut)) / 60_000);
  return (
    <li className="relative grid gap-2 overflow-hidden rounded-lg border border-line bg-raised py-3 pl-5 pr-4 sm:grid-cols-[130px_1fr_auto] sm:items-start">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: couleur }} />
      <span>
        <span className="block font-semibold tabular-nums text-ink">
          {formatHeure(rdv.debut)} – {formatHeure(rdv.fin)}
        </span>
        <span className="block text-small text-ink-muted">{formatDuree(duree)}</span>
      </span>
      <span className="min-w-0">
        {rdv.clienteId ? (
          <Link to={`/collaborateur/clients/${rdv.clienteId}`} className="font-semibold text-ink underline-offset-2 hover:underline">
            {rdv.client || "Client"}
          </Link>
        ) : (
          <span className="font-semibold text-ink">{rdv.client || "Client"}</span>
        )}
        <span className="block text-ink">{rdv.prestation}</span>
        {rdv.options.length > 0 && <span className="block text-small text-ink-muted">+ {rdv.options.join(", ")}</span>}
        {rdv.note && <span className="mt-1 block rounded-md bg-nude px-3 py-2 text-small text-ink">« {rdv.note} »</span>}
      </span>
      <span className="flex items-center gap-3 sm:flex-col sm:items-end">
        {rdv.prixCentimes !== null && <span className="font-semibold tabular-nums text-ink">{formatPrix(rdv.prixCentimes)}</span>}
        {rdv.telephone && (
          <a href={`tel:${rdv.telephone.replace(/\s+/g, "")}`} className={cx("inline-flex h-11 items-center gap-2 rounded-full px-3 text-small font-semibold text-prune hover:bg-nude")}>
            <IconeTelephone taille={16} />
            <span>Appeler</span>
          </a>
        )}
      </span>
    </li>
  );
}
