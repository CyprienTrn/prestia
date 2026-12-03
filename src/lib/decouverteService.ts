import { supabase } from "@/lib/supabase";
import { ETAT_INITIAL, lireEtat, type EtatDecouverte } from "@/lib/decouverte";

/**
 * Progression de la découverte, enregistrée dans la table decouverte (suit le pro d'un appareil à l'autre).
 * Si la table n'est pas encore installée ou ne répond pas, le navigateur prend le relais :
 * la visite fonctionne quand même, simplement sans suivre d'un appareil à l'autre.
 */

const cleLocale = (userId: string) => `prestia-decouverte:${userId}`;

function lireLocal(userId: string): EtatDecouverte | null {
  try {
    const brut = localStorage.getItem(cleLocale(userId));
    return brut ? lireEtat(JSON.parse(brut)) : null;
  } catch {
    return null;
  }
}

function ecrireLocal(userId: string, etat: EtatDecouverte) {
  try {
    localStorage.setItem(cleLocale(userId), JSON.stringify(etat));
  } catch {
    // Navigation privée ou stockage plein : la progression ne sera simplement pas gardée.
  }
}

type Ligne = {
  proposee_at: string | null;
  mode: string | null;
  etape: number;
  terminee_at: string | null;
  astuces_vues: string[] | null;
  astuces_auto: boolean;
};

export async function lireDecouverte(userId: string): Promise<EtatDecouverte> {
  const { data, error } = await supabase
    .from("decouverte")
    .select("proposee_at, mode, etape, terminee_at, astuces_vues, astuces_auto")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return lireLocal(userId) ?? ETAT_INITIAL;
  if (!data) return lireLocal(userId) ?? ETAT_INITIAL;
  const l = data as Ligne;
  const etat = lireEtat({
    proposeeLe: l.proposee_at,
    mode: l.mode,
    etape: l.etape,
    termineeLe: l.terminee_at,
    astucesVues: l.astuces_vues ?? [],
    astucesAuto: l.astuces_auto,
  });
  ecrireLocal(userId, etat);
  return etat;
}

export async function enregistrerDecouverte(userId: string, etat: EtatDecouverte): Promise<void> {
  ecrireLocal(userId, etat);
  await supabase.from("decouverte").upsert(
    {
      user_id: userId,
      proposee_at: etat.proposeeLe,
      mode: etat.mode,
      etape: etat.etape,
      terminee_at: etat.termineeLe,
      astuces_vues: etat.astucesVues,
      astuces_auto: etat.astucesAuto,
    },
    { onConflict: "user_id" },
  );
}
