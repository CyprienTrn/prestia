import { supabase } from "@/lib/supabase";
import type { SemaineType } from "@/lib/exceptionsPlanningService";
import { enveloppe, lireHorairesSemaine, versJson, type HorairesSemaine } from "@/lib/horairesSemaine";

type ProHoraires = Pick<SemaineType, "joursOuverts" | "heureOuverture" | "heureFermeture"> & { id: string };

/** Colonne absente : la migration 20261121090000 n'a pas encore été exécutée. */
const colonneAbsente = (error: { code?: string; message: string }) =>
  error.code === "42703" || error.code === "PGRST204" || /horaires_semaine/.test(error.message);

/** Horaires jour par jour. Sans la nouvelle colonne, ils sont déduits des anciennes (mêmes horaires chaque jour). */
export async function getHorairesSemaine(pro: ProHoraires): Promise<HorairesSemaine> {
  const { data, error } = await supabase
    .from("pros")
    .select("horaires_semaine, jours_ouverts, heure_ouverture, heure_fermeture")
    .eq("id", pro.id)
    .single();

  if (error) {
    if (colonneAbsente(error)) return lireHorairesSemaine(null, pro);
    throw new Error(error.message);
  }
  return lireHorairesSemaine(data.horaires_semaine, {
    joursOuverts: (data.jours_ouverts as number[] | null) ?? pro.joursOuverts,
    heureOuverture: (data.heure_ouverture as number | null) ?? pro.heureOuverture,
    heureFermeture: (data.heure_fermeture as number | null) ?? pro.heureFermeture,
  });
}

/**
 * Enregistre le détail par jour et recalcule les anciennes colonnes (jours ouverts, première ouverture,
 * dernière fermeture), toujours lues par le reste de l'application.
 */
export async function enregistrerHorairesSemaine(proId: string, semaine: HorairesSemaine) {
  const resume = enveloppe(semaine);
  const { error } = await supabase
    .from("pros")
    .update({
      horaires_semaine: versJson(semaine),
      jours_ouverts: resume.joursOuverts,
      heure_ouverture: resume.heureOuverture,
      heure_fermeture: resume.heureFermeture,
    })
    .eq("id", proId);

  if (error) {
    if (colonneAbsente(error)) {
      throw new Error("La base n'est pas encore prête pour les horaires par jour : exécutez la migration des horaires.");
    }
    throw new Error(error.message);
  }
  return resume;
}
