import { Navigate, Outlet, useLocation } from "react-router";
import { EspaceNav } from "@/components/espace/EspaceNav";
import { useAuth } from "@/hooks/useAuth";
import { PageLoader } from "@/components/ui/PageLoader";

/**
 * Espace du professionnel connecté.
 * Vérifie la session Supabase et redirige vers /acces-interdit si non authentifiée.
 */
export function EspaceLayout() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  // Pendant la vérification de la session : écran d'ouverture sobre, aux couleurs de la marque.
  if (loading) {
    return <PageLoader variant="global" />;
  }

  if (!user) {
    return <Navigate to="/acces-interdit" replace state={{ from: location }} />;
  }

  const role = profile?.role ?? user.user_metadata?.role;
  if (role === "cliente") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-dvh bg-surface font-sans text-body text-ink lg:flex">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-raised focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:shadow-card"
      >
        Aller au contenu
      </a>
      <EspaceNav />
      <div id="contenu" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        <Outlet context={{ location }} />
      </div>
    </div>
  );
}
