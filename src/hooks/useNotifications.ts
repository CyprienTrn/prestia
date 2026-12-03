import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { mesNotifications } from "@/lib/notificationsService";

export const cleNotifications = ["notifications"] as const;

/* Un seul canal temps réel pour toute l'application, quel que soit le nombre de cloches affichées. */
type Abonnement = { canal: ReturnType<typeof supabase.channel>; utilisateurs: number; userId: string };
let abonnement: Abonnement | null = null;

function abonner(queryClient: QueryClient, userId: string) {
  if (abonnement && abonnement.userId !== userId) {
    supabase.removeChannel(abonnement.canal);
    abonnement = null;
  }
  if (abonnement) {
    abonnement.utilisateurs++;
  } else {
    const rafraichir = () => queryClient.invalidateQueries({ queryKey: cleNotifications });
    const canal = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, rafraichir)
      .subscribe((statut: string) => {
        if (statut === "SUBSCRIBED") rafraichir();
      });
    abonnement = { canal, utilisateurs: 1, userId };
  }
  return () => {
    if (!abonnement) return;
    abonnement.utilisateurs--;
    if (abonnement.utilisateurs <= 0) {
      supabase.removeChannel(abonnement.canal);
      abonnement = null;
    }
  };
}

export function useNotifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;

  useEffect(() => (userId ? abonner(queryClient, userId) : undefined), [queryClient, userId]);

  const requete = useQuery({
    queryKey: cleNotifications,
    queryFn: mesNotifications,
    enabled: !!userId,
    staleTime: 60_000,
    // Les rappels et le résumé du jour sont créés à la lecture : on relit de temps en temps.
    refetchInterval: 15 * 60_000,
  });

  const notifications = useMemo(() => requete.data ?? [], [requete.data]);
  /** La pastille ne compte que les notifications importantes non lues. */
  const importantes = notifications.filter((n) => !n.lu && n.niveau === "important").length;
  const nonLues = notifications.filter((n) => !n.lu).length;

  return { ...requete, notifications, importantes, nonLues };
}
