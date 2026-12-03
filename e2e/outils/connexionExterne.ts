import type { Browser, BrowserContext, Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expect } from "@playwright/test";
import { MOT_DE_PASSE } from "./donnees";
import { clientPublic, cleSession } from "./supabaseLocal";

/**
 * Outils des tests de connexion externe (Google, Apple).
 * Les fournisseurs ne sont pas joignables depuis les tests : on crée le compte tel que Supabase le crée
 * à leur retour (fournisseur dans app_metadata, aucun rôle), puis on rejoue le retour dans l'application.
 */

export const INTENTION = "prestia-connexion-sociale";

export async function supprimerComptes(admin: SupabaseClient, prefixe: string) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (!u.email?.startsWith(prefixe)) continue;
    await admin.from("pros").delete().eq("user_id", u.id);
    await admin.from("profiles").delete().eq("id", u.id);
    await admin.auth.admin.deleteUser(u.id);
  }
}

/** Compte créé par un fournisseur externe ; `nom` à null pour Apple, qui ne le transmet pas. */
export async function creerCompteExterne(admin: SupabaseClient, fournisseur: "google" | "apple", email: string, nom: string | null) {
  const meta = nom ? { full_name: nom, name: nom, email } : { email };
  const app = { provider: fournisseur, providers: [fournisseur] };
  const { data, error } = await admin.auth.admin.createUser({ email, password: MOT_DE_PASSE, email_confirm: true, user_metadata: meta, app_metadata: app });
  expect(error, `compte ${email}`).toBeNull();
  await admin.auth.admin.updateUserById(data.user!.id, { app_metadata: app });
  return { id: data.user!.id, email };
}

/** Navigateur déjà connecté à ce compte (session rangée comme le fait supabase-js). */
export async function ouvrirSession(browser: Browser, baseURL: string, email: string): Promise<{ page: Page; contexte: BrowserContext }> {
  const { data, error } = await clientPublic().auth.signInWithPassword({ email, password: MOT_DE_PASSE });
  expect(error, `connexion de ${email}`).toBeNull();
  const contexte = await browser.newContext({
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: cleSession(), value: JSON.stringify(data.session) }] }],
    },
  });
  return { page: await contexte.newPage(), contexte };
}

/** Réglages publics de Supabase : seuls ces fournisseurs sont activés, quel que soit le Supabase local. */
export async function activerFournisseurs(page: Page, ...fournisseurs: Array<"google" | "apple">) {
  const external = { email: true, google: fournisseurs.includes("google"), apple: fournisseurs.includes("apple") };
  await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external, disable_signup: false } }));
}

/** Le départ vers le fournisseur revient aussitôt sur l'application (même origine) : sessionStorage reste lisible. */
export async function simulerDepart(page: Page, baseURL: string) {
  const departs: URL[] = [];
  await page.route("**/auth/v1/authorize**", (route) => {
    departs.push(new URL(route.request().url()));
    return route.fulfill({ status: 302, headers: { location: new URL("/__fournisseur-simule", baseURL).href } });
  });
  await page.route("**/__fournisseur-simule", (route) => route.fulfill({ contentType: "text/html", body: "<p>Page du fournisseur simulée</p>" }));
  return departs;
}

export const lireIntention = async (page: Page) =>
  JSON.parse((await page.evaluate((cle) => sessionStorage.getItem(cle), INTENTION)) ?? "null") as Record<string, unknown> | null;
