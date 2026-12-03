import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { SemaineType } from "@/lib/exceptionsPlanningService";
import { depuisEnveloppe, versSemaineType } from "@/lib/horairesSemaine";
import { getHorairesSemaine } from "@/lib/horairesService";

type ProHoraires = Pick<SemaineType, "joursOuverts" | "heureOuverture" | "heureFermeture"> & { id: string };

export const cleHorairesSemaine = (proId: string | undefined) => ["horaires-semaine", proId] as const;

/**
 * Horaires habituels jour par jour (page Horaires, agenda…).
 * Tant que la requête n'a pas répondu, les anciennes colonnes de la pro servent d'aperçu.
 */
export function useHorairesSemaine(pro: ProHoraires | null | undefined) {
  const requete = useQuery({
    queryKey: cleHorairesSemaine(pro?.id),
    queryFn: () => getHorairesSemaine(pro!),
    enabled: !!pro,
  });

  const horaires = useMemo(
    () => requete.data ?? (pro ? depuisEnveloppe(pro) : null),
    [requete.data, pro],
  );
  const semaine = useMemo<SemaineType | null>(() => (horaires ? versSemaineType(horaires) : null), [horaires]);

  return { ...requete, horaires, semaine };
}
