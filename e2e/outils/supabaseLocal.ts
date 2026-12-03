import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Connexion à la base Supabase locale (Docker), et à elle seule.
 * Les adresses et clés viennent de « supabase status » : rien n'est écrit en dur,
 * et un garde-fou refuse toute adresse qui ne serait pas sur cette machine.
 */
export type SupabaseLocal = { url: string; anonKey: string; serviceKey: string };

let enCache: SupabaseLocal | null = null;

export function lireSupabaseLocal(): SupabaseLocal {
  if (enCache) return enCache;

  // Valeurs imposées (CI par exemple), sinon lues auprès de la CLI.
  let url = process.env.E2E_SUPABASE_URL;
  let anonKey = process.env.E2E_SUPABASE_ANON_KEY;
  let serviceKey = process.env.E2E_SUPABASE_SERVICE_KEY;

  if (!url || !anonKey || !serviceKey) {
    let sortie: string;
    try {
      sortie = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      throw new Error(
        "Supabase local ne répond pas. Lancez d'abord « npx supabase start » (Docker doit être démarré), puis relancez les tests.",
      );
    }
    const valeurs = Object.fromEntries(
      sortie
        .split(/\r?\n/)
        .map((ligne) => ligne.match(/^([A-Z_]+)="?(.*?)"?$/))
        .filter((m): m is RegExpMatchArray => !!m)
        .map((m) => [m[1], m[2]]),
    );
    url ??= valeurs.API_URL;
    anonKey ??= valeurs.ANON_KEY ?? valeurs.PUBLISHABLE_KEY;
    serviceKey ??= valeurs.SERVICE_ROLE_KEY ?? valeurs.SECRET_KEY;
  }

  if (!url || !anonKey || !serviceKey) {
    throw new Error("Impossible de lire l'adresse et les clés de Supabase local (« npx supabase status -o env »).");
  }
  const hote = new URL(url).hostname;
  if (!["127.0.0.1", "localhost", "0.0.0.0", "host.docker.internal"].includes(hote)) {
    throw new Error(`Les tests de bout en bout refusent de tourner sur ${url} : ils ne s'exécutent que sur Supabase local.`);
  }

  enCache = { url, anonKey, serviceKey };
  return enCache;
}

/** Client administrateur : prépare et vérifie les données, sans règles d'accès. */
export function clientAdmin(): SupabaseClient {
  const { url, serviceKey } = lireSupabaseLocal();
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Client « navigateur » pour se connecter avec un compte de test. */
export function clientPublic(): SupabaseClient {
  const { url, anonKey } = lireSupabaseLocal();
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Clé sous laquelle supabase-js range la session dans le navigateur : « sb-<premier morceau de l'hôte>-auth-token »,
 * soit « sb-127-auth-token » en local. Si votre client Supabase définit un autre storageKey, indiquez-le dans E2E_CLE_SESSION.
 */
export function cleSession() {
  return process.env.E2E_CLE_SESSION ?? `sb-${new URL(lireSupabaseLocal().url).hostname.split(".")[0]}-auth-token`;
}
