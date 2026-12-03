import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { AccountMenu } from "@/components/AccountMenu";
import { EtatCarte } from "@/components/espace/EspaceUI";
import { Messagerie } from "@/components/messagerie/Messagerie";
import { useAuth } from "@/hooks/useAuth";
import { useNonLus } from "@/hooks/useMessagerie";
import { useTitle } from "@/hooks/useTitle";

/** Côté client : routes /messages et /messages/:conversationId. */
export function MessagesClientePage() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const nonLus = useNonLus();
  useTitle(nonLus ? `(${nonLus}) Messages` : "Messages");

  if (loading) return <PageLoader variant="global" />;

  return (
    <div className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-30 border-b border-line bg-raised/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="font-display text-title-2 font-semibold text-ink no-underline">
            Prestia
          </Link>
          {user ? (
            <AccountMenu />
          ) : (
            <Link to="/login" state={{ from: location }} className="text-small font-semibold text-prune no-underline hover:underline">
              Se connecter
            </Link>
          )}
        </div>
      </header>

      {user ? (
        <main className="mx-auto max-w-[1180px] lg:h-[calc(100dvh-4rem)] lg:p-6">
          <div className="h-full lg:overflow-hidden lg:rounded-lg lg:border lg:border-line lg:bg-raised lg:shadow-card">
            <Messagerie role="client" base="/messages" />
          </div>
        </main>
      ) : (
        <main className="px-4 py-16">
          <EtatCarte
            titre="Connectez-vous pour retrouver vos messages"
            action={
              <Button type="button" onClick={() => navigate("/login", { state: { from: location } })}>
                Se connecter
              </Button>
            }
          >
            Vos échanges avec les professionnels sont privés : ils ne s'affichent qu'une fois connecté.
          </EtatCarte>
        </main>
      )}
    </div>
  );
}
