import { Link } from "react-router";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/hooks/useAuth";
import { AccountMenu } from "@/components/AccountMenu";

/** Boutons un peu plus compacts sur téléphone (40 px), taille normale ensuite (44 px). */
const BOUTON =
  "inline-flex h-10 items-center justify-center whitespace-nowrap rounded-md px-3.5 text-small font-semibold no-underline transition-colors sm:h-11 sm:px-4 sm:text-body";

/**
 * En-tête des pages publiques : collant, sur une seule ligne, même sur un petit téléphone
 * (le lien « Vous êtes prothésiste ? » n'apparaît qu'à partir de la tablette : la page d'accueil
 * a déjà son encart « Créer ma page »).
 */
export function SiteHeader() {
  const { loading, isAuthenticated } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md supports-[backdrop-filter]:bg-surface/80">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-3 px-5 sm:px-6">
        <Logo className="h-6 sm:h-7" />

        {loading ? (
          <div className="text-small text-ink-muted" aria-live="polite">
            <span className="hidden sm:inline">Connexion en cours…</span>
            <span aria-hidden="true" className="inline-block size-5 animate-spin rounded-full border-2 border-prune-soft border-t-prune sm:hidden" />
          </div>
        ) : isAuthenticated ? (
          <nav aria-label="Compte" className="flex items-center gap-3">
            {/* Pour un pro, le menu affiche aussi le bouton « Mon espace » et ses raccourcis. */}
            <AccountMenu />
          </nav>
        ) : (
          <nav aria-label="Liens principaux" className="flex items-center gap-1.5 sm:gap-2">
            <Link to="/espace/agenda" className="hidden h-11 items-center px-3 font-semibold text-ink no-underline hover:text-prune md:inline-flex">
              Vous êtes prothésiste ?
            </Link>
            <Link to="/login" className={`${BOUTON} border border-line bg-raised text-ink hover:bg-nude`}>
              Se connecter
            </Link>
            <Link to="/register" className={`${BOUTON} bg-prune text-on-prune hover:bg-prune-hover`}>
              S'inscrire
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
