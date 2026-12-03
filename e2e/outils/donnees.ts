import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Dossier des sessions et des identifiants créés par la préparation (ignoré par git). */
export const DOSSIER_AUTH = join(process.cwd(), "e2e", ".auth");
export const FICHIER_DONNEES = join(DOSSIER_AUTH, "donnees.json");

export const MOT_DE_PASSE = "Prestia-Tests-2026!";

/** Comptes de test, recréés à chaque lancement. */
export const COMPTES = {
  pro: { email: "pro.e2e@prestia.test", nom: "Camille Roux", role: "pro" as const },
  client: { email: "lea.e2e@prestia.test", nom: "Léa Martin", role: "client" as const },
  client2: { email: "zoe.e2e@prestia.test", nom: "Zoé Bernard", role: "client" as const },
};

export type NomCompte = keyof typeof COMPTES;

export type Donnees = {
  utilisateurs: Record<NomCompte, string>;
  pro: { id: string; slug: string; nom: string };
  prestations: { pose: string; remplissage: string };
};

export const fichierSession = (compte: NomCompte) => join(DOSSIER_AUTH, `${compte}.json`);

export function lireDonnees(): Donnees {
  return JSON.parse(readFileSync(FICHIER_DONNEES, "utf8")) as Donnees;
}

/** Noms des tables et colonnes utilisées par les tests, réunis ici si votre schéma les nomme autrement. */
export const SCHEMA = {
  rendezVous: "rendez_vous",
  colonnesRdv: { nom: "cliente_nom", email: "cliente_email", telephone: "cliente_telephone" },
  fichesClients: "clientes",
} as const;

/** Découverte déjà proposée, sans bulle automatique : l'état du pro de test pour tous les autres tests. */
export const DECOUVERTE_DISCRETE = (userId: string) => ({
  user_id: userId,
  proposee_at: "2026-01-01T00:00:00Z",
  mode: null,
  etape: 0,
  terminee_at: null,
  astuces_vues: [],
  astuces_auto: false,
});
