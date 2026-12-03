import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "./outils/fixtures";
import { activerFournisseurs, creerCompteExterne, lireIntention, ouvrirSession, simulerDepart, supprimerComptes } from "./outils/connexionExterne";
import { lireSupabaseLocal } from "./outils/supabaseLocal";

/**
 * Connexion avec Apple.
 * Comme pour Google, Apple n'est pas joignable : le compte est créé tel que Supabase le crée au retour d'Apple,
 * c'est-à-dire sans nom et, souvent, avec une adresse relais masquée.
 */
test.describe.configure({ mode: "serial" });

const PREFIXE = "e2e-apple-";
const compteApple = (admin: SupabaseClient, alias: string) => creerCompteExterne(admin, "apple", `${PREFIXE}${alias}@privaterelay.exemple.test`, null);

test.beforeAll(async ({ admin }) => supprimerComptes(admin, PREFIXE));
test.afterAll(async ({ admin }) => supprimerComptes(admin, PREFIXE));

test.describe("Connexion avec Apple", () => {
  test("@mobile le bouton de connexion part chez Apple avec la bonne adresse de retour", async ({ visiteur, baseURL }) => {
    await activerFournisseurs(visiteur, "google", "apple");
    const departs = await simulerDepart(visiteur, baseURL!);
    await visiteur.goto("/login");

    const apple = visiteur.getByRole("button", { name: "Continuer avec Apple" });
    const google = visiteur.getByRole("button", { name: "Continuer avec Google" });
    // Apple exige un bouton au moins aussi grand que les autres.
    const [tailleApple, tailleGoogle] = await Promise.all([apple.boundingBox(), google.boundingBox()]);
    expect(tailleApple!.height).toBeGreaterThanOrEqual(tailleGoogle!.height);
    expect(tailleApple!.width).toBeGreaterThanOrEqual(tailleGoogle!.width);

    await apple.click();
    await expect(visiteur.getByText("Page du fournisseur simulée")).toBeVisible();
    expect(departs).toHaveLength(1);
    expect(departs[0].origin).toBe(new URL(lireSupabaseLocal().url).origin);
    expect(departs[0].searchParams.get("provider")).toBe("apple");
    expect(departs[0].searchParams.get("redirect_to")).toBe(new URL("/connexion/retour", baseURL!).href);
  });

  test("inscription : profil et nom saisis partent avec Apple", async ({ visiteur, baseURL }) => {
    await activerFournisseurs(visiteur, "apple");
    await simulerDepart(visiteur, baseURL!);
    await visiteur.goto("/register");
    await visiteur.getByRole("radio", { name: /Prothésiste/ }).check({ force: true });
    await visiteur.getByPlaceholder("Ex : Atelier Lou").fill("Atelier Zoé");
    await visiteur.getByRole("button", { name: "Continuer avec Apple" }).click();
    await expect(visiteur.getByText("Page du fournisseur simulée")).toBeVisible();
    expect(await lireIntention(visiteur)).toMatchObject({ action: "connexion", fournisseur: "apple", role: "pro", nom: "Atelier Zoé" });
  });

  test("@mobile un nouveau compte Apple, sans nom, choisit son profil et donne son nom", async ({ browser, baseURL, admin }) => {
    const compte = await compteApple(admin, "zoe");
    const { page, contexte } = await ouvrirSession(browser, baseURL!, compte.email);

    await page.goto("/connexion/retour");
    await expect(page.getByRole("heading", { level: 1, name: "Bienvenue sur Prestia" })).toBeVisible();
    await page.getByRole("radio", { name: "Je suis professionnel" }).click();
    const continuer = page.getByRole("button", { name: "Continuer" });
    await expect(continuer).toBeDisabled();
    await page.getByLabel("Nom ou nom commercial").fill("Atelier Zoé");
    await continuer.click();
    await expect(page).toHaveURL(/\/espace\/agenda$/);

    const { data: profil } = await admin.from("profiles").select("role, full_name").eq("id", compte.id).single();
    expect(profil).toEqual({ role: "pro", full_name: "Atelier Zoé" });
    const { data: utilisateur } = await admin.auth.admin.getUserById(compte.id);
    expect(utilisateur.user?.user_metadata).toMatchObject({ role: "pro", full_name: "Atelier Zoé" });
    await contexte.close();
  });

  test("depuis l'inscription avec le nom : rien n'est redemandé", async ({ browser, baseURL, admin }) => {
    const compte = await compteApple(admin, "lou");
    const { page, contexte } = await ouvrirSession(browser, baseURL!, compte.email);
    await page.addInitScript(
      ([cle, valeur]) => sessionStorage.setItem(cle, valeur),
      ["prestia-connexion-sociale", JSON.stringify({ action: "connexion", fournisseur: "apple", role: "client", nom: "Lou Martin", le: Date.now() })] as const,
    );
    await page.goto("/connexion/retour");
    await expect(page).toHaveURL(new URL("/", baseURL!).href);
    const { data: profil } = await admin.from("profiles").select("role, full_name").eq("id", compte.id).single();
    expect(profil).toEqual({ role: "client", full_name: "Lou Martin" });
    await contexte.close();
  });

  test("page Compte : l'adresse relais d'Apple est affichée", async ({ browser, baseURL, admin }) => {
    const compte = await compteApple(admin, "max");
    const { page, contexte } = await ouvrirSession(browser, baseURL!, compte.email);
    await page.goto("/connexion/retour");
    await page.getByRole("radio", { name: "Je suis client" }).click();
    await page.getByLabel("Nom complet").fill("Max Durand");
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page).toHaveURL(new URL("/", baseURL!).href);

    await activerFournisseurs(page, "google", "apple");
    await page.goto("/compte");
    const section = page.getByRole("region", { name: "Moyens de connexion" });
    // Le compte de test est créé par l'administration : l'identité porte l'e-mail du compte.
    await expect(section).toContainText(compte.email);
    await contexte.close();
  });
});
