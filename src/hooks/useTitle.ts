import { useEffect } from "react";

/** Met à jour le titre de l'onglet : « <titre> · Prestia ». */
export function useTitle(titre?: string) {
  useEffect(() => {
    document.title = titre ? `${titre} · Prestia` : "Prestia — Trouvez votre professionnel ongulaire";
  }, [titre]);
}
