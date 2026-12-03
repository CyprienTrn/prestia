import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getOrCreateMyPro } from "@/lib/supabaseService";

/**
 * Profil du professionnel connecté, partagé par tous les écrans de l'espace
 * (même clé que AgendaPage et HorairesPage : une seule requête, un seul cache).
 */
export function useMyPro() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-pro", user?.id],
    queryFn: getOrCreateMyPro,
    enabled: !!user,
  });
}
