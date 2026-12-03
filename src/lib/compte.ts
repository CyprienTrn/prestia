import { supabase } from "@/lib/supabase";

/**
 * Initiale affichée dans la bulle du compte : première lettre du nom, sinon de l'e-mail.
 * Ignore les espaces, chiffres et symboles en tête (« 2 Léa » → « L »), garde les accents (« élodie » → « É »).
 */
export function initialeCompte(...sources: Array<string | null | undefined>) {
  for (const source of sources) {
    const lettre = source?.trim().match(/\p{L}/u)?.[0];
    if (lettre) return lettre.toLocaleUpperCase("fr-FR");
  }
  return "P";
}

/** Premier mot du nom, pour saluer la personne (« Léa Martin » → « Léa »). */
export const prenomCompte = (nom: string | null | undefined) => nom?.trim().split(/\s+/)[0] ?? "";

/** URL publique de la photo de compte (bucket portfolio), ou chaîne vide. */
export function urlAvatar(chemin: string | null | undefined) {
  return chemin ? supabase.storage.from("portfolio").getPublicUrl(chemin).data.publicUrl : "";
}

/**
 * Page où revenir après la connexion (?suite=/rejoindre/…). Chemin interne seulement :
 * jamais une autre adresse (« //site » ou « https:// »), pour ne pas servir de redirection ouverte.
 */
export function cheminSuite(recherche: string): string | null {
  const suite = new URLSearchParams(recherche).get("suite");
  if (!suite || !suite.startsWith("/") || suite.startsWith("//") || suite.includes("\\")) return null;
  return suite;
}
