import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { CLE_MON_EQUIPE, monEquipe } from "@/lib/equipeService";

/**
 * Place de la personne connectée dans l'équipe d'un salon (null : aucune).
 * Partagé par l'espace collaborateur et le menu du compte : une seule requête.
 */
export function useMonEquipe(actif = true) {
  const { user } = useAuth();
  return useQuery({ queryKey: [...CLE_MON_EQUIPE, user?.id], queryFn: monEquipe, enabled: !!user && actif, staleTime: 60_000 });
}
