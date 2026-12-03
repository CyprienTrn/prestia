import { supabase } from "@/lib/supabase";

/** Ligne de la table profiles telle que l'application l'utilise. */
export type MonProfil = {
  id: string;
  full_name: string | null;
  avatar_path: string | null;
  role: "pro" | "client" | null;
  landing_page: string | null;
};

export type ChangementsProfil = Partial<Pick<MonProfil, "full_name" | "avatar_path" | "landing_page">> & { email?: string | null };

const COLONNES = "id, full_name, avatar_path, role, landing_page";

export class ErreurProfil extends Error {}

const MESSAGE_DROITS =
  "Votre profil n'a pas pu être enregistré : la base refuse la modification. Exécutez la migration des profils, puis réessayez.";

/** Profil de la personne connectée, ou null s'il n'existe pas (ou n'est pas lisible). */
export async function getMonProfil(userId: string): Promise<MonProfil | null> {
  const { data, error } = await supabase.from("profiles").select(COLONNES).eq("id", userId).maybeSingle();
  if (error) throw new ErreurProfil(error.message);
  return (data as MonProfil | null) ?? null;
}

/**
 * Enregistre les changements et renvoie le profil à jour.
 * Une mise à jour bloquée par les règles d'accès ne renvoie aucune erreur, seulement zéro ligne :
 * on le vérifie, et on crée le profil s'il manque.
 */
export async function enregistrerProfil(userId: string, changements: ChangementsProfil): Promise<MonProfil> {
  const maj = await supabase.from("profiles").update(changements).eq("id", userId).select(COLONNES);
  if (maj.error) throw new ErreurProfil(maj.error.message);
  const ligne = (maj.data as MonProfil[] | null)?.[0];
  if (ligne) return ligne;

  // Aucune ligne modifiée : le profil n'existe pas encore pour ce compte.
  const creation = await supabase
    .from("profiles")
    .insert({ id: userId, ...changements })
    .select(COLONNES)
    .single();
  if (creation.error) throw new ErreurProfil(MESSAGE_DROITS);
  return creation.data as MonProfil;
}
