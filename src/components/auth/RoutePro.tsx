import { Navigate, Outlet, useLocation } from "react-router";
import { Capsules } from "@/components/espace/EspaceUI";
import { useAuth } from "@/hooks/useAuth";
import { useRolePro } from "@/hooks/useRolePro";

/**
 * Garde des routes de l'espace pro, avec la même règle que l'en-tête (useRolePro) :
 * si le bouton « Mon espace » s'affiche, l'espace s'ouvre.
 * - pas de session : page de connexion, avec retour prévu vers la page demandée ;
 * - session d'un client : page « accès interdit » ;
 * - pendant la vérification : écran d'attente, jamais de redirection prématurée.
 */
export function RoutePro() {
  const { user } = useAuth();
  const { estPro, pret } = useRolePro();
  const location = useLocation();

  if (!pret) {
    return (
      <div role="status" className="grid min-h-[60dvh] place-items-center px-4">
        <div className="flex flex-col items-center gap-3">
          <Capsules className="animate-pulse" />
          <p className="text-small text-ink-muted">Ouverture de votre espace…</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!estPro) return <Navigate to="/acces-interdit" replace state={{ from: location }} />;
  return <Outlet />;
}
