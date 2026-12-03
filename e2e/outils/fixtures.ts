import { test as base, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clientAdmin } from "./supabaseLocal";
import { fichierSession, lireDonnees, SCHEMA, type Donnees, type NomCompte } from "./donnees";

type Session = { page: Page; contexte: BrowserContext };

type Outils = {
  /** Identifiants créés par la préparation. */
  donnees: Donnees;
  /** Accès administrateur à Supabase local, pour préparer ou vérifier un état. */
  admin: SupabaseClient;
  /** Ouvre un navigateur déjà connecté (plusieurs comptes peuvent coexister dans un même test). */
  connecter: (compte: NomCompte) => Promise<Page>;
  /** Navigateur sans session. */
  visiteur: Page;
};

/** Garde-fou : aucune requête ne doit partir vers un projet Supabase hébergé. */
async function proteger(contexte: BrowserContext, interdits: string[]) {
  await contexte.route(/\.supabase\.(co|in)\//, async (route) => {
    interdits.push(route.request().url());
    await route.abort();
  });
}

async function nouveauContexte(browser: Browser, compte: NomCompte | null, interdits: string[]) {
  const contexte = await browser.newContext({
    storageState: compte ? fichierSession(compte) : undefined,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  });
  await proteger(contexte, interdits);
  return contexte;
}

export const test = base.extend<Outils & { interdits: string[] }>({
  interdits: async ({}, use) => {
    const interdits: string[] = [];
    await use(interdits);
    expect(interdits, "requêtes vers un Supabase hébergé : vérifiez les variables VITE_ du serveur de test").toEqual([]);
  },

  donnees: async ({}, use) => {
    await use(lireDonnees());
  },

  admin: async ({}, use) => {
    await use(clientAdmin());
  },

  connecter: async ({ browser, interdits }, use) => {
    const ouvertes: Session[] = [];
    await use(async (compte) => {
      const contexte = await nouveauContexte(browser, compte, interdits);
      const page = await contexte.newPage();
      ouvertes.push({ page, contexte });
      return page;
    });
    await Promise.all(ouvertes.map((s) => s.contexte.close()));
  },

  visiteur: async ({ browser, interdits }, use) => {
    const contexte = await nouveauContexte(browser, null, interdits);
    await use(await contexte.newPage());
    await contexte.close();
  },
});

export { expect };

/* ------------------------------------------------------------------ */
/* Aides pour préparer des données                                     */
/* ------------------------------------------------------------------ */

/** Rendez-vous créé directement en base (le parcours de réservation n'est pas testé ici). */
export async function creerRendezVous(
  admin: SupabaseClient,
  donnees: Donnees,
  options: { email: string; nom: string; debut: Date; prestation?: "pose" | "remplissage"; enLigne?: boolean },
) {
  const prestation = options.prestation ?? "pose";
  const duree = prestation === "pose" ? 90 : 75;
  const { data, error } = await admin
    .from(SCHEMA.rendezVous)
    .insert({
      pro_id: donnees.pro.id,
      debut: options.debut.toISOString(),
      fin: new Date(options.debut.getTime() + duree * 60_000).toISOString(),
      [SCHEMA.colonnesRdv.nom]: options.nom,
      [SCHEMA.colonnesRdv.email]: options.email,
      prestation_id: donnees.prestations[prestation],
      prestation_nom: prestation === "pose" ? "Pose complète gel" : "Remplissage gel",
      en_ligne: options.enLigne ?? true,
    })
    .select("id")
    .single();
  expect(error, "création du rendez-vous").toBeNull();
  return data!.id as string;
}

export const dansJours = (jours: number, heure = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  d.setHours(heure, 0, 0, 0);
  return d;
};

/** Supprime ce qu'un test a créé, pour que les autres partent d'un état connu. */
export async function viderActivite(admin: SupabaseClient, donnees: Donnees) {
  const utilisateurs = Object.values(donnees.utilisateurs);
  await admin.from("notifications").delete().in("user_id", utilisateurs);
  await admin.from("notification_preferences").delete().in("user_id", utilisateurs);
  await admin.from("conversations").delete().eq("pro_id", donnees.pro.id);
  await admin.from(SCHEMA.rendezVous).delete().eq("pro_id", donnees.pro.id);
  await admin.from("fidelite_programmes").delete().eq("pro_id", donnees.pro.id);
  await admin.from("fidelite_recompenses").delete().eq("pro_id", donnees.pro.id);
  await admin.from("fidelite_cartes").delete().eq("pro_id", donnees.pro.id);
  await admin.from(SCHEMA.fichesClients).delete().eq("pro_id", donnees.pro.id);
}
