import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { Badge, EtatCarte, PageHeader, cx } from "@/components/espace/EspaceUI";
import { CartesClientes } from "@/components/fidelite/CartesClientes";
import { ReglagesProgramme } from "@/components/fidelite/ReglagesProgramme";
import { clesFidelite, useCartes, usePrestationsFidelite, useProgramme, useRecompenses } from "@/hooks/useFidelite";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { synchroniser } from "@/lib/fideliteService";

type Onglet = "programme" | "cartes";

/** Espace pro : programme de fidélité. Route /espace/fidelite. */
export function FidelitePage() {
  useTitle("Fidélité");
  const queryClient = useQueryClient();
  const requetePro = useMyPro();
  const pro = requetePro.data;
  const programme = useProgramme(pro?.id);
  const recompenses = useRecompenses(pro?.id);
  const prestations = usePrestationsFidelite(pro?.id);
  const cartes = useCartes(!!pro);
  const [onglet, setOnglet] = useState<Onglet>("programme");
  const [synchro, setSynchro] = useState<{ enCours: boolean; credites: number }>({ enCours: false, credites: 0 });

  // À l'ouverture : on crédite les rendez-vous terminés depuis la dernière visite.
  const actif = programme.data?.actif ?? false;
  useEffect(() => {
    if (!actif) return;
    let annule = false;
    setSynchro({ enCours: true, credites: 0 });
    synchroniser()
      .then((credites) => {
        if (annule) return;
        setSynchro({ enCours: false, credites });
        if (credites > 0) void queryClient.invalidateQueries({ queryKey: clesFidelite.cartes });
      })
      .catch(() => !annule && setSynchro({ enCours: false, credites: 0 }));
    return () => {
      annule = true;
    };
  }, [actif, queryClient]);

  const chargement = requetePro.isLoading || programme.isLoading || recompenses.isLoading || prestations.isLoading;
  if (chargement) return <PageLoader variant="global" pleinEcran={false} />;

  const erreur = requetePro.error || programme.error || recompenses.error || prestations.error;
  if (erreur || !pro || !programme.data) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Le programme de fidélité n'a pas pu être chargé"
          action={
            <Button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: clesFidelite.tout })}>
              Réessayer
            </Button>
          }
        >
          {erreur instanceof Error ? erreur.message : "Vérifiez votre connexion puis réessayez."}
        </EtatCarte>
      </main>
    );
  }

  const nbCartes = cartes.data?.length ?? 0;

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="max-w-6xl">
        <PageHeader
          titre="Fidélité"
          description="Récompensez les clients qui reviennent. Vous fixez les règles, Prestia tient les comptes après chaque rendez-vous."
          actions={programme.data.actif ? <Badge ton="sauge">Programme actif</Badge> : <Badge ton="contour">En pause</Badge>}
        />

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Fidélité" className="inline-flex rounded-full bg-nude p-1">
            {(
              [
                ["programme", "Programme"],
                ["cartes", nbCartes ? `Cartes clients · ${nbCartes}` : "Cartes clients"],
              ] as const
            ).map(([valeur, libelle]) => (
              <button
                key={valeur}
                type="button"
                role="tab"
                aria-selected={onglet === valeur}
                onClick={() => setOnglet(valeur)}
                className={cx(
                  "h-10 rounded-full px-4 text-small transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                  onglet === valeur ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
                )}
              >
                {libelle}
              </button>
            ))}
          </div>
          {synchro.credites > 0 && (
            <p role="status" className="text-small text-sauge">
              {synchro.credites} visite{synchro.credites > 1 ? "s" : ""} créditée{synchro.credites > 1 ? "s" : ""} depuis votre dernier passage.
            </p>
          )}
        </div>

        {onglet === "programme" ? (
          <ReglagesProgramme
            pro={{ id: pro.id, nom: pro.nom, teinte: pro.teinte ?? null }}
            programme={programme.data}
            recompenses={recompenses.data ?? []}
            prestations={prestations.data ?? []}
          />
        ) : (
          <CartesClientes
            proNom={pro.nom}
            programme={programme.data}
            recompenses={recompenses.data ?? []}
            cartes={cartes.data ?? []}
            chargement={cartes.isLoading || synchro.enCours}
          />
        )}
      </div>
    </main>
  );
}
