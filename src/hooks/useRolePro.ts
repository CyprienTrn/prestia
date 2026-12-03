import { useAuth } from "@/hooks/useAuth";
import { useMonProfil } from "@/hooks/useMonProfil";

/**
 * Une seule règle pour savoir si la personne connectée est pro, partagée par l'en-tête (bouton « Mon espace »,
 * raccourcis de la bulle) et par la route protégée de l'espace : l'un ne peut plus proposer ce que l'autre refuse.
 *
 * Sources, de la plus sûre à la moins sûre :
 * 1. la ligne profiles lue dans la base (le rôle ne peut pas y être changé depuis le navigateur) ;
 * 2. le profil déjà chargé par useAuth, pendant la lecture (ou si elle échoue) : même table, même réponse, sans attendre ;
 * 3. le rôle choisi à l'inscription, seulement s'il n'existe aucun profil (ou s'il est illisible).
 * La source 3 n'est jamais utilisée quand l'une des deux premières répond : pas de bouton qui apparaît puis disparaît.
 */
export function useRolePro() {
  const { user, loading, profile } = useAuth();
  const { profil, charge, existe, isError } = useMonProfil();
  const roleAuth = (profile as { role?: string | null } | null | undefined)?.role ?? null;
  const inscritPro = user?.user_metadata?.role === "pro";

  let estPro: boolean;
  if (existe) estPro = profil.role === "pro";
  else if (!charge && roleAuth) estPro = roleAuth === "pro"; // lecture en cours ou en échec
  else estPro = inscritPro;

  // Décision définitive : session connue, et profil lu (ou illisible : on ne bloque pas indéfiniment).
  const pret = !loading && (!user || charge || isError);

  return { estPro, pret };
}
