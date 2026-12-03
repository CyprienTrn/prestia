import { useEffect, useRef, useState } from "react";

export type StatutSauvegarde = "repos" | "attente" | "enregistrement" | "enregistre" | "erreur";

/**
 * Enregistre automatiquement `valeur` après `delai` ms sans modification.
 * Les modifications en attente sont envoyées si le composant est démonté (changement de fiche).
 * Passer une valeur mémoïsée (useMemo) pour éviter des comparaisons inutiles.
 */
export function useSauvegardeAuto<T>(valeur: T, enregistrer: (valeur: T) => Promise<unknown>, delai = 800) {
  const [statut, setStatut] = useState<StatutSauvegarde>("repos");
  const derniereEnregistree = useRef(JSON.stringify(valeur));
  const enAttente = useRef<T | null>(null);
  const enregistrerRef = useRef(enregistrer);

  useEffect(() => {
    enregistrerRef.current = enregistrer;
  });

  useEffect(() => {
    const json = JSON.stringify(valeur);
    if (json === derniereEnregistree.current) {
      enAttente.current = null;
      return;
    }
    enAttente.current = valeur;
    setStatut("attente");
    const minuteur = window.setTimeout(async () => {
      setStatut("enregistrement");
      try {
        await enregistrerRef.current(valeur);
        derniereEnregistree.current = json;
        enAttente.current = null;
        setStatut("enregistre");
      } catch {
        setStatut("erreur");
      }
    }, delai);
    return () => window.clearTimeout(minuteur);
  }, [valeur, delai]);

  // Au démontage : ne pas perdre la dernière frappe.
  useEffect(
    () => () => {
      if (enAttente.current !== null) void enregistrerRef.current(enAttente.current);
    },
    [],
  );

  return statut;
}
