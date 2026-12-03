import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { AvatarPersonne } from "@/components/equipe/Avatar";
import { FichePersonne } from "@/components/equipe/FichePersonne";
import { PlanningEquipe } from "@/components/equipe/PlanningEquipe";
import { Badge, EtatCarte, PageHeader, cx } from "@/components/espace/EspaceUI";
import { useHorairesSemaine } from "@/hooks/useHorairesSemaine";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import {
  LIBELLES_ACCES,
  compteurEquipe,
  etatAcces,
  idsEnService,
  limiteEquipe,
  nomComplet,
  placeLibre,
  trierEquipe,
  type Collaborateur,
} from "@/lib/equipe";
import { cleEquipe, listerEquipe } from "@/lib/equipeService";
import { resumerSemaine } from "@/lib/horairesSemaine";
import { CLE_FORMULE, maFormule } from "@/lib/pageSignatureService";
import { listPrestations } from "@/lib/prestationsService";

/** Espace pro : l'équipe du salon (route /espace/equipe). */
export function EquipePage() {
  useTitle("Équipe");
  const pro = useMyPro();
  const proId = pro.data?.id;
  const formule = useQuery({ queryKey: CLE_FORMULE, queryFn: maFormule, enabled: !!proId });
  const equipe = useQuery({ queryKey: cleEquipe(proId), queryFn: () => listerEquipe(proId!), enabled: !!proId });
  const prestations = useQuery({ queryKey: ["prestations", proId], queryFn: () => listPrestations(proId!), enabled: !!proId });
  const { horaires: horairesSalon } = useHorairesSemaine(pro.data ?? null);
  const [ouverte, setOuverte] = useState<Collaborateur | "nouveau" | null>(null);

  const liste = useMemo(() => trierEquipe(equipe.data ?? []), [equipe.data]);
  const nomFormule = formule.data?.formule ?? "essentiel";
  const enService = useMemo(() => idsEnService(liste, nomFormule), [liste, nomFormule]);
  const libre = placeLibre(liste, nomFormule);
  const limite = limiteEquipe(nomFormule);

  if (pro.isLoading || formule.isLoading || equipe.isLoading) return <PageLoader variant="global" pleinEcran={false} />;
  if (!proId || equipe.isError || formule.isError) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte ton="alerte" titre="L'équipe n'a pas pu se charger">
          {equipe.error instanceof Error && /collaborateurs/.test(equipe.error.message)
            ? "La base n'est pas encore prête : exécutez la migration de l'équipe (20261214090000_collaborateurs.sql)."
            : "Vérifiez votre connexion puis rechargez la page."}
        </EtatCarte>
      </main>
    );
  }

  const ordreSuivant = Math.max(0, ...liste.map((c) => c.ordre)) + 1;
  const ajouter = (
    <Button type="button" onClick={() => setOuverte("nouveau")} disabled={!libre}>
      Ajouter un collaborateur
    </Button>
  );

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-[1080px]">
        <PageHeader
          titre="Équipe"
          description="Chaque collaborateur a ses horaires, ses prestations et son propre accès à son agenda et à ses clients. Vos clients choisissent avec qui réserver."
          actions={<div className="hidden sm:block">{ajouter}</div>}
        />

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-raised px-4 py-3">
          <p className="text-ink">
            <span className="font-semibold">{compteurEquipe(liste, nomFormule)}</span>
            <span className="text-ink-muted"> · formule {nomFormule === "signature" ? "Signature" : "Essentiel"}</span>
          </p>
          {limite !== null && (
            <p className="text-small text-ink-muted">
              {libre ? `Vous compris, ${limite} personnes actives au plus.` : "Votre équipe est complète."}{" "}
              <Link to="/espace/abonnement" className="font-semibold text-prune underline-offset-2 hover:underline">
                Signature : équipe sans limite
              </Link>
            </p>
          )}
        </div>

        <ul aria-label="Membres de l'équipe" className="mt-4 grid gap-3 md:grid-cols-2">
          {liste.map((c) => {
            const suspendu = c.actif && !enService.has(c.id);
            const acces = etatAcces(c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setOuverte(c)}
                  aria-label={`${c.titulaire ? `${c.prenom} (vous)` : nomComplet(c)} : modifier`}
                  className={cx(
                    "flex w-full items-start gap-4 rounded-lg border border-line bg-raised p-4 text-left transition-colors hover:border-ink-muted",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
                  )}
                >
                  <AvatarPersonne prenom={c.prenom} couleur={c.couleur} taille={44} attenue={!c.actif || suspendu} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{c.titulaire ? `${c.prenom} (vous)` : nomComplet(c)}</span>
                      {c.titulaire ? (
                        <Badge ton="prune">Titulaire</Badge>
                      ) : !c.actif ? (
                        <Badge ton="contour">Inactif</Badge>
                      ) : suspendu ? (
                        <Badge ton="alerte">Suspendu</Badge>
                      ) : (
                        <Badge ton={acces === "relie" ? "sauge" : "contour"}>{LIBELLES_ACCES[acces]}</Badge>
                      )}
                    </span>
                    <span className="mt-1 block text-small text-ink-muted">
                      {c.horaires ? resumerSemaine(c.horaires).replace(/^Ouvert/, "Présent") : "Horaires du salon"}
                    </span>
                    <span className="block text-small text-ink-muted">
                      {c.toutesPrestations ? "Toutes les prestations" : `${c.prestations.length} prestation${c.prestations.length > 1 ? "s" : ""}`}
                      {" · "}
                      {c.reservable ? "réservable en ligne" : "pas réservable en ligne"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {liste.length === 1 && (
          <p className="mt-4 rounded-lg bg-nude p-5 text-ink">
            Vous travaillez seul pour l'instant. Ajoutez un collaborateur : vos clients pourront le choisir en réservant, et il retrouvera son agenda sur son
            propre compte.
          </p>
        )}

        <div className="mt-6 sm:hidden">{ajouter}</div>

        <PlanningEquipe proId={proId} equipe={liste} />
      </div>

      {ouverte && (
        <FichePersonne
          key={ouverte === "nouveau" ? "nouveau" : ouverte.id}
          proId={proId}
          personne={ouverte === "nouveau" ? null : ouverte}
          prestations={prestations.data ?? []}
          horairesSalon={horairesSalon}
          placeLibre={libre}
          enService={ouverte === "nouveau" ? true : enService.has(ouverte.id)}
          ordreSuivant={ordreSuivant}
          onFermer={() => setOuverte(null)}
        />
      )}
    </main>
  );
}
