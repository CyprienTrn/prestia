import { useEffect } from "react";
import { useLocation } from "react-router";

/**
 * Remonte en haut de page à chaque changement d'URL,
 * ou défile jusqu'à l'ancre (#prestations…) si l'URL en contient une.
 */
export function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const cible = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (cible) {
        cible.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}
