import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { useAuth } from "@/hooks/useAuth";
import { useTitle } from "@/hooks/useTitle";
import { formatDate } from "@/lib/affichage";
import { codeEquipe, messageEquipe } from "@/lib/equipe";
import { CLE_MON_EQUIPE, lireInvitation, rejoindreEquipe } from "@/lib/equipeService";

/** Invitation à rejoindre l'équipe d'un salon (route /rejoindre/:cle, lien reçu par e-mail). */
export function RejoindreEquipePage() {
  useTitle("Rejoindre l'équipe");
  const { cle = "" } = useParams();
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const invitation = useQuery({ queryKey: ["invitation-equipe", cle], queryFn: () => lireInvitation(cle), retry: false });
  const rejoindre = useMutation({
    mutationFn: () => rejoindreEquipe(cle),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CLE_MON_EQUIPE });
      navigate("/collaborateur", { replace: true });
    },
  });

  if (loading || invitation.isLoading) return <PageLoader variant="global" />;
  const suite = `?suite=${encodeURIComponent(`/rejoindre/${cle}`)}`;
  const inv = invitation.data;

  return (
    <main className="flex min-h-dvh flex-col bg-surface px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <Logo />
      </div>
      <div className="mx-auto my-auto w-full max-w-md py-10">
        {!inv ? (
          <div className="rounded-lg border border-line bg-raised p-6 text-center">
            <h1 className="font-display text-title-1 text-ink">Ce lien n'est plus valable</h1>
            <p className="mt-3 text-ink-muted">Il a expiré ou a déjà servi. Demandez un nouveau lien au titulaire du salon.</p>
            <Link to="/" className={cx(boutonSecondaire, "mt-6 no-underline")}>
              Retour à l'accueil
            </Link>
          </div>
        ) : (
          <div className="rounded-lg border border-line bg-raised p-6">
            <p className="text-label uppercase tracking-[0.14em] text-ink-muted">Invitation</p>
            <h1 className="mt-2 font-display text-title-1 text-ink">Rejoignez l'équipe de {inv.atelier}</h1>
            <p className="mt-3 text-ink">
              Bonjour {inv.prenom}, avec votre compte Prestia vous retrouvez votre agenda et les fiches de vos clients, où que vous soyez.
            </p>
            <p className="mt-3 text-small text-ink-muted">
              Invitation envoyée à {inv.email}, valable jusqu'au {formatDate(inv.expireLe)}.
            </p>

            {rejoindre.isError && (
              <div role="alert" className="mt-5 rounded-md bg-nude px-4 py-3 text-small text-ink">
                {messageEquipe(rejoindre.error)}
                {codeEquipe(rejoindre.error) === "email_different" && user?.email && (
                  <span className="mt-1 block text-ink-muted">Vous êtes connecté avec {user.email}.</span>
                )}
              </div>
            )}

            {user ? (
              <div className="mt-6 grid gap-3">
                <Button type="button" onClick={() => rejoindre.mutate()} disabled={rejoindre.isPending}>
                  {rejoindre.isPending ? "Un instant…" : "Rejoindre l'équipe"}
                </Button>
                {codeEquipe(rejoindre.error) === "email_different" && (
                  <button type="button" className={boutonSecondaire} onClick={async () => {
                      await signOut();
                      navigate(`/login${suite}`);
                    }}>
                    Changer de compte
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-6 grid gap-3">
                <Link to={`/login${suite}`} className="inline-flex h-12 items-center justify-center rounded-md bg-prune px-6 font-semibold text-on-prune no-underline transition-colors hover:bg-prune-hover">
                  Se connecter
                </Link>
                <Link to={`/register${suite}`} className={cx(boutonSecondaire, "no-underline")}>
                  Créer mon compte
                </Link>
                <p className="text-small text-ink-muted">Utilisez l'adresse e-mail à laquelle l'invitation a été envoyée.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
