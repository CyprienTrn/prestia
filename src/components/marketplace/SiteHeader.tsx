import { Link } from "react-router";
import { Logo } from "@/components/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { AccountMenu } from "@/components/AccountMenu";

export function SiteHeader() {
  const { loading, isAuthenticated } = useAuth();

  return (
    <header className="border-b border-line bg-raised">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo />

        {loading ? (
          <div className="text-ink-muted text-small">Connexion en cours…</div>
        ) : isAuthenticated ? (
          <nav aria-label="Compte" className="flex items-center gap-3">
            {/* Pour un pro, le menu affiche aussi le bouton « Mon espace » et ses raccourcis. */}
            <AccountMenu />
          </nav>
        ) : (
          <nav aria-label="Liens principaux" className="flex flex-wrap items-center gap-2">
            <Link
              to="/espace/agenda"
              className="inline-flex h-11 items-center px-3 text-ink no-underline hover:underline"
            >
              Vous êtes prothésiste ?
            </Link>
            <ButtonLink variant="secondary" size="md" to="/login">
              Se connecter
            </ButtonLink>
            <ButtonLink variant="primary" size="md" to="/register">
              S'inscrire
            </ButtonLink>
          </nav>
        )}
      </div>
    </header>
  );
}
