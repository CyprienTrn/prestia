import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

/**
 * Page affichée quand l'utilisateur tente d'accéder à une zone protégée
 * sans être connecté. Elle invite à se rendre sur la marketplace publique
 * ou à se connecter.
 *
 * Une redirection automatique vers la marketplace est proposée après 5 secondes.
 */
export function AccesInterditPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate("/", { replace: true });
    }, 5000);

    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="min-h-dvh bg-surface px-4">
      <div className="flex min-h-dvh flex-col items-center justify-center text-center">
        <div className="flex flex-col items-center gap-2 mb-12">
          <Link
            to="/"
            className="text-prune font-display font-semibold text-title-2 no-underline"
          >
            Prestia
          </Link>
          <span className="w-1 h-1 rounded-full bg-prune" />
        </div>

        <div className="mb-8">
          <div className="inline-flex size-16 items-center justify-center rounded-full bg-prune-soft text-prune mb-4">
            <Icon name="x" size={24} />
          </div>
        </div>

        <h1 className="text-ink font-display text-title-1 mb-4">
          Accès interdit
        </h1>
        <p className="text-ink-muted text-body-lg max-w-md mx-auto mb-10 leading-relaxed">
          Cette page est réservée aux utilisateurs connectés. Vous pouvez
          continuer à parcourir la marketplace sans compte, ou vous connecter
          pour accéder à votre espace professionnel.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
          <ButtonLink variant="secondary" size="lg" to="/" className="min-w-[180px]">
            Aller sur la marketplace
          </ButtonLink>
          <ButtonLink variant="primary" size="lg" to="/login" className="min-w-[180px]">
            Se connecter
          </ButtonLink>
        </div>

        <p className="mt-8 text-small text-ink-muted">
          Redirection automatique vers la marketplace dans{" "}
          <span className="font-semibold text-ink">5 secondes</span>.
        </p>
      </div>
    </div>
  );
}