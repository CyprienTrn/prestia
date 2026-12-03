import { useQuery } from "@tanstack/react-query";
import { WeekAgenda } from "@/components/espace/WeekAgenda";
import { Button } from "@/components/ui/Button";
import { EtatCarte } from "@/components/espace/EspaceUI";
import { useAuth } from "@/hooks/useAuth";
import { useTitle } from "@/hooks/useTitle";
import { getOrCreateMyPro } from "@/lib/supabaseService";
import { PageLoader } from "@/components/ui/PageLoader";

/** Agenda du professionnel connecté. */
export function AgendaPage() {
  useTitle("Agenda");
  const { user } = useAuth();
  const { data: pro, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["my-pro", user?.id],
    queryFn: getOrCreateMyPro,
    enabled: !!user,
  });

  if (isLoading) return <PageLoader variant="agenda" pleinEcran={false} />;

  if (error) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte
          ton="alerte"
          titre="Votre agenda n'a pas pu être chargé"
          action={
            <Button type="button" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? "Nouvelle tentative…" : "Réessayer"}
            </Button>
          }
        >
          <p>Vérifiez votre connexion puis réessayez. Si le problème persiste, contactez le support Prestia.</p>
          {import.meta.env.DEV && (
            <p className="mt-3 rounded-sm bg-nude px-3 py-2 text-left text-small">
              {error instanceof Error ? error.message : String(error)}
            </p>
          )}
        </EtatCarte>
      </main>
    );
  }

  if (!pro) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte titre="Aucun profil professionnel">
          Ce compte n'est associé à aucun profil professionnel pour le moment.
        </EtatCarte>
      </main>
    );
  }

  return <WeekAgenda pro={pro} />;
}

