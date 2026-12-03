import type { Page } from "@playwright/test";
import { expect, test } from "./outils/fixtures";
import { activerFournisseurs, creerCompteExterne, INTENTION, ouvrirSession, supprimerComptes } from "./outils/connexionExterne";
import { lireSupabaseLocal } from "./outils/supabaseLocal";

/**
 * Connexion avec Google.
 * Google lui-même n'est pas joignable depuis les tests : on simule ce qu'il laisse derrière lui,
 * un compte Supabase créé par le fournisseur « google », sans rôle, puis on rejoue le retour dans l'application.
 * Le départ vers Google est vérifié en interceptant l'appel à Supabase.
 */
test.describe.configure({ mode: "serial" });

const PREFIXE = "e2e-google-";
const creerCompteGoogle = (admin: Parameters<typeof supprimerComptes>[0], alias: string, nom: string) =>
  creerCompteExterne(admin, "google", `${PREFIXE}${alias}@exemple.test`, nom);
const googleActive = (page: Page) => activerFournisseurs(page, "google");

test.beforeAll(async ({ admin }) => supprimerComptes(admin, PREFIXE));
test.afterAll(async ({ admin }) => supprimerComptes(admin, PREFIXE));

test.describe("Connexion avec Google", () => {
  test("@mobile un nouveau compte Google choisit « professionnel » et arrive dans son espace", async ({ browser, baseURL, admin }) => {
    const compte = await creerCompteGoogle(admin, "ines", "Inès Moreau");
    const { page, contexte } = await ouvrirSession(browser, baseURL!, compte.email);

    await page.goto("/connexion/retour");
    await expect(page.getByRole("heading", { level: 1, name: "Bienvenue, Inès" })).toBeVisible();
    const continuer = page.getByRole("button", { name: "Continuer" });
    await expect(continuer).toBeDisabled();
    await page.getByRole("radio", { name: /Je suis professionnel/ }).click();
    await continuer.click();
    await expect(page).toHaveURL(/\/espace\/agenda$/);

    const { data: profil } = await admin.from("profiles").select("role, full_name, role_choisi_le").eq("id", compte.id).single();
    expect(profil).toMatchObject({ role: "pro", full_name: "Inès Moreau" });
    expect(profil?.role_choisi_le).not.toBeNull();
    const { data: utilisateur } = await admin.auth.admin.getUserById(compte.id);
    expect(utilisateur.user?.user_metadata.role).toBe("pro");

    // Connexion suivante : plus rien n'est demandé.
    await page.goto("/connexion/retour");
    await expect(page).toHaveURL(/\/espace\/agenda$/);
    await contexte.close();
  });

  test("un nouveau compte Google choisit « client » : marketplace, et pas d'accès à l'espace pro", async ({ browser, baseURL, admin }) => {
    const compte = await creerCompteGoogle(admin, "noe", "Noé Petit");
    const { page, contexte } = await ouvrirSession(browser, baseURL!, compte.email);

    await page.goto("/connexion/retour");
    await page.getByRole("radio", { name: /Je suis client/ }).click();
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page).toHaveURL(new URL("/", baseURL!).href);

    const { data: profil } = await admin.from("profiles").select("role").eq("id", compte.id).single();
    expect(profil?.role).toBe("client");
    await page.goto("/espace/agenda");
    await expect(page).not.toHaveURL(/\/espace\/agenda$/);
    await contexte.close();
  });

  test("depuis la page d'inscription, le profil déjà choisi est appliqué sans redemander", async ({ browser, baseURL, admin }) => {
    const compte = await creerCompteGoogle(admin, "rose", "Rose Blanc");
    const { page, contexte } = await ouvrirSession(browser, baseURL!, compte.email);
    await page.addInitScript(
      ([cle, valeur]) => sessionStorage.setItem(cle, valeur),
      [INTENTION, JSON.stringify({ action: "connexion", fournisseur: "google", role: "pro", le: Date.now() })] as const,
    );

    await page.goto("/connexion/retour");
    await expect(page).toHaveURL(/\/espace\/agenda$/);
    const { data: profil } = await admin.from("profiles").select("role").eq("id", compte.id).single();
    expect(profil?.role).toBe("pro");
    await contexte.close();
  });

  test("un compte inscrit par e-mail qui revient de Google n'a rien à choisir", async ({ connecter }) => {
    const page = await connecter("client");
    await page.goto("/connexion/retour");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("radiogroup", { name: "Votre profil" })).toHaveCount(0);
  });

  test("@mobile le bouton de la page de connexion part chez Google avec la bonne adresse de retour", async ({ visiteur, baseURL }) => {
    await googleActive(visiteur);
    let depart: URL | null = null;
    await visiteur.route("**/auth/v1/authorize**", async (route) => {
      depart = new URL(route.request().url());
      await route.fulfill({ contentType: "text/html", body: "<title>Google</title><p>Page de Google simulée</p>" });
    });

    await visiteur.goto("/login");
    await visiteur.getByRole("button", { name: "Continuer avec Google" }).click();
    await expect(visiteur.getByText("Page de Google simulée")).toBeVisible();
    expect(depart).not.toBeNull();
    expect(depart!.origin).toBe(new URL(lireSupabaseLocal().url).origin);
    expect(depart!.searchParams.get("provider")).toBe("google");
    expect(depart!.searchParams.get("redirect_to")).toBe(new URL("/connexion/retour", baseURL!).href);
    expect(depart!.searchParams.get("code_challenge_method")?.toLowerCase()).toBe("s256");
  });

  test("inscription : le profil « Prothésiste » coché part avec Google", async ({ visiteur, baseURL }) => {
    await googleActive(visiteur);
    // Retour immédiat sur l'application (même origine) : l'intention rangée dans sessionStorage y est lisible.
    await visiteur.route("**/auth/v1/authorize**", (route) =>
      route.fulfill({ status: 302, headers: { location: new URL("/__google-simule", baseURL!).href } }),
    );
    await visiteur.route("**/__google-simule", (route) => route.fulfill({ contentType: "text/html", body: "<p>Page de Google simulée</p>" }));
    await visiteur.goto("/register");
    await visiteur.getByRole("radio", { name: /Prothésiste/ }).check({ force: true });
    await visiteur.getByRole("button", { name: "Continuer avec Google" }).click();
    await expect(visiteur.getByText("Page de Google simulée")).toBeVisible();
    const intention = await visiteur.evaluate((cle) => sessionStorage.getItem(cle), INTENTION);
    expect(JSON.parse(intention ?? "{}")).toMatchObject({ action: "connexion", fournisseur: "google", role: "pro" });
  });

  test("Google désactivé dans Supabase : aucun bouton", async ({ visiteur }) => {
    await activerFournisseurs(visiteur);
    await visiteur.goto("/login");
    await expect(visiteur.getByRole("button", { name: /Google/ })).toHaveCount(0);
    await expect(visiteur.getByRole("button", { name: /Apple/ })).toHaveCount(0);
  });

  test("connexion annulée chez Google : message clair et retour à la connexion", async ({ visiteur }) => {
    await visiteur.goto("/connexion/retour?error=access_denied&error_description=The+user+denied+the+request");
    await expect(visiteur.getByRole("heading", { level: 1, name: "Connexion interrompue" })).toBeVisible();
    await expect(visiteur.getByText("Vous avez annulé la connexion avec Google.")).toBeVisible();
    await visiteur.getByRole("link", { name: "Revenir à la connexion" }).click();
    await expect(visiteur).toHaveURL(/\/login$/);
  });

  test("page Compte : relier Google part chez Google et prévoit le retour sur le compte", async ({ connecter, baseURL }) => {
    const page = await connecter("client");
    await googleActive(page);
    await page.route("**/auth/v1/user/identities/authorize**", (route) =>
      route.fulfill({ json: { url: new URL("/__google-simule", baseURL!).href } }),
    );
    await page.route("**/__google-simule", (route) => route.fulfill({ contentType: "text/html", body: "<p>Page de Google simulée</p>" }));

    await page.goto("/compte");
    const section = page.getByRole("region", { name: "Moyens de connexion" });
    await expect(section.getByText("Non relié")).toBeVisible();
    await section.getByRole("button", { name: "Relier mon compte Google" }).click();
    await expect(page.getByText("Page de Google simulée")).toBeVisible();
    const intention = await page.evaluate((cle) => sessionStorage.getItem(cle), INTENTION);
    expect(JSON.parse(intention ?? "{}")).toMatchObject({ action: "liaison", fournisseur: "google", suite: "/compte" });
  });
});
