import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getMonProfil, type MonProfil } from "@/lib/profilService";

export const cleMonProfil = (userId: string | undefined) => ["mon-profil", userId] as const;

/**
 * Profil de la personne connectée, partagé par la bulle du compte et la page /compte.
 * Lu directement dans la table profiles (et non dans useAuth, qui n'est pas rechargé après un enregistrement) :
 * une photo enregistrée apparaît partout sans recharger la page.
 * Tant que la lecture n'a pas répondu, le profil de useAuth sert d'aperçu.
 */
export function useMonProfil() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;

  const requete = useQuery({
    queryKey: cleMonProfil(userId),
    queryFn: () => getMonProfil(userId!),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });

  const depuisAuth = profile as Partial<MonProfil> | null | undefined;
  const lu = requete.data;
  const profil = {
    nom: (lu?.full_name ?? depuisAuth?.full_name ?? "").trim(),
    avatarPath: lu ? lu.avatar_path : (depuisAuth?.avatar_path ?? null),
    role: lu?.role ?? depuisAuth?.role ?? null,
    landingPage: lu?.landing_page ?? depuisAuth?.landing_page ?? null,
  };

  /** À appeler après un enregistrement : la bulle et la page se mettent à jour tout de suite. */
  function definir(maj: MonProfil) {
    queryClient.setQueryData(cleMonProfil(userId), maj);
  }

  return {
    ...requete,
    profil,
    /** La ligne profiles a été lue (qu'elle existe ou non). */
    charge: requete.isSuccess,
    /** Une ligne profiles existe pour ce compte. */
    existe: requete.isSuccess && lu !== null,
    definir,
  };
}
