import { Navigate, Outlet, type Location } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { PageLoader } from "@/components/ui/PageLoader";

/**
 * Route protégée : redirige vers /connexion si l'utilisateur n'est pas authentifié.
 * À utiliser comme `element` d'une route parent dont les enfants sont des `<Route>` imbriqués.
 *
 * Exemple :
 *   <Route path="/espace" element={<PrivateRoute />}>
 *     <Route path="agenda" element={<AgendaPage />} />
 *   </Route>
 */
export function PrivateRoute({ location }: { location?: Location } = {}) {
  const { user, loading } = useAuth();

  // Pendant le chargement de la session, on n'affiche rien
  if (loading) {
    return <PageLoader variant="global" />;
  }

  if (!user) {
    return <Navigate to="/acces-interdit" replace state={{ from: location }} />;
  }

  // Rendre les routes enfants (Outlet de React Router)
  return <Outlet />;
}